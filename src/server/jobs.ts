import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Annotation, JobState, PromptPackage } from "@/lib/types";
import { analyze, visionModel, visionReady } from "./vision";
import { SYSTEM_PROMPT } from "./vision/shared";
import { buildTemplatePrompt } from "./prompt-template";
import { getProvider } from "./providers";
import { DATA_DIR, PUBLIC_DIR, ensureDirs, exists } from "./storage";

export interface JobRequest {
  cleanFrame: Buffer; // native-resolution clean frame for the vision model
  modelFrame: Buffer; // clean frame at model resolution: the world-model first frame
  annotatedFrame: Buffer;
  contextFrames: { offsetSec: number; png: Buffer }[];
  annotations: Annotation[];
  instructions: string;
  actionType: string;
  durationSec: number;
  seed: number;
  /** Simulate a specific outcome instead of the intended success. */
  outcome?: string;
  /** Optional coach-edited prompt: skips the vision step. */
  promptOverride?: PromptPackage;
}

// Survives Next dev hot reloads.
const g = globalThis as unknown as { __afterplayJobs?: Map<string, JobState> };
const jobs = (g.__afterplayJobs ??= new Map());

const CACHE_FILE = path.join(DATA_DIR, "cache.json");
type Cache = { prompts: Record<string, PromptPackage>; videos: Record<string, string> };

async function readCache(): Promise<Cache> {
  try {
    return JSON.parse(await fs.readFile(CACHE_FILE, "utf8"));
  } catch {
    return { prompts: {}, videos: {} };
  }
}
async function writeCache(c: Cache) {
  await fs.writeFile(CACHE_FILE, JSON.stringify(c, null, 1));
}

const hash = (...parts: (string | Buffer)[]) => {
  const h = crypto.createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest("hex").slice(0, 24);
};

export function getJob(id: string) {
  return jobs.get(id);
}

/** Public URL for a finished clip: demo clips are static, generated ones stream from /api/media. */
function urlFor(jobId: string, videoPath: string) {
  if (videoPath.startsWith(PUBLIC_DIR)) return "/" + path.relative(PUBLIC_DIR, videoPath).split(path.sep).join("/");
  return `/api/media/${path.basename(videoPath, ".mp4")}`;
}

export function startJob(req: JobRequest): JobState {
  const id = crypto.randomUUID();
  const job: JobState = { id, status: "queued", stage: "Queued", startedAt: Date.now() };
  jobs.set(id, job);
  void run(job, req);
  return job;
}

async function run(job: JobState, req: JobRequest) {
  const set = (p: Partial<JobState>) => Object.assign(job, p);
  try {
    await ensureDirs();
    const provider = getProvider();
    if (!provider.ready()) throw new Error(`Video provider "${provider.id}" is not configured: ${provider.note()}`);
    const cache = await readCache();

    // 1. Prompt: coach override, cached, vision model, or template fallback.
    let prompt = req.promptOverride;
    const promptKey = hash(visionModel(), SYSTEM_PROMPT, req.cleanFrame, req.annotatedFrame, JSON.stringify(req.annotations), req.instructions, req.actionType, String(req.durationSec), req.outcome ?? "");
    if (!prompt && cache.prompts[promptKey]) prompt = cache.prompts[promptKey];
    if (!prompt) {
      if (visionReady()) {
        set({ status: "analyzing", stage: "Reading the play: players, ball, planned trajectory" });
        prompt = await analyze({
          cleanFramePng: req.cleanFrame,
          annotatedFramePng: req.annotatedFrame,
          contextFrames: req.contextFrames,
          annotations: req.annotations,
          instructions: req.instructions,
          actionType: req.actionType,
          durationSec: req.durationSec,
          outcome: req.outcome,
        });
        prompt.plain_prompt = buildTemplatePrompt(req).plain_prompt;
      } else {
        prompt = buildTemplatePrompt(req);
      }
      cache.prompts[promptKey] = prompt;
      await writeCache(cache);
    }
    set({ prompt });

    // 2. Video: cached by first frame + caption + duration + seed + provider.
    const videoKey = hash(provider.id, req.modelFrame, JSON.stringify(prompt.caption), String(req.durationSec), String(req.seed), req.actionType);
    const cachedPath = cache.videos[videoKey];
    if (cachedPath && (await exists(cachedPath))) {
      set({ status: "succeeded", stage: "Loaded from cache", cached: true, provider: provider.id, videoUrl: urlFor(job.id, cachedPath), finishedAt: Date.now() });
      return;
    }
    set({ status: "generating", stage: "Sending first frame to the world model", provider: provider.id });
    const out = await provider.generate(
      { jobId: job.id, firstFramePng: req.modelFrame, prompt, durationSec: req.durationSec, seed: req.seed, actionType: req.actionType },
      (stage) => set({ stage }),
    );
    // Show the caption the world model really used (FastPAN2's rewrite in rewrite mode).
    if (out.usedCaption && prompt.prompt_mode === "rewrite") {
      try {
        set({ prompt: { ...prompt, caption: JSON.parse(out.usedCaption) } });
      } catch {}
    }
    const fresh = await readCache();
    fresh.videos[videoKey] = out.videoPath;
    await writeCache(fresh);
    set({ status: "succeeded", stage: "Done", videoUrl: urlFor(job.id, out.videoPath), finishedAt: Date.now() });
  } catch (err) {
    console.error("[afterplay] job failed", job.id, err);
    set({ status: "failed", stage: "Failed", error: err instanceof Error ? err.message : String(err), finishedAt: Date.now() });
  }
}
