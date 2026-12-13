import type { RenderStatus, VideoProvider } from "./types";

/**
 * FastPAN2 hosted on Reactor (docs.reactor.inc/preview/fast-pan2-8q4x2m):
 *   POST /files {name,size,mime_type} -> PUT presigned_url (no API key)
 *   POST /generations {model:"reactor/fast-pan2", input:{prompt, prompt_mode, seconds, seed, starting_frame}}
 *   GET /generations/{id} until succeeded -> files: output.mp4, last_frame.png, result.json
 * prompt_mode "raw": prompt is our 7-key PAN 2 caption as one JSON string.
 * prompt_mode "rewrite": prompt is plain text; Reactor rewrites it into a caption using the frame.
 */
const API = () => (process.env.REACTOR_BASE_URL || "https://api.reactor.inc").replace(/\/$/, "");
const MODEL = () => process.env.REACTOR_MODEL || "reactor/fast-pan2";
const key = () => process.env.REACTOR_API_KEY || "";

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json", ...(init.headers || {}) },
  }).catch((err: Error & { cause?: { code?: string } }) => {
    throw new Error(`Could not reach Reactor (${err.cause?.code || err.message}).`);
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let msg = body.slice(0, 400);
    try {
      const j = JSON.parse(body);
      msg = j.error?.message ? `${j.error.code ?? ""} ${j.error.message}`.trim() : msg;
    } catch {}
    throw new Error(`Reactor ${init.method || "GET"} ${path} returned ${res.status}: ${msg}`);
  }
  return res;
}

type Gen = {
  status: "queued" | "running" | "succeeded" | "failed";
  files?: { name: string; url: string }[] | null;
  error?: { code: string; message: string } | null;
};

const getGen = async (id: string) => (await (await call(`/generations/${encodeURIComponent(id)}`)).json()) as Gen;
const fileUrl = (g: Gen, name: string) => g.files?.find((f) => f.name === name)?.url;

/** result.json holds the caption FastPAN2 actually used (our raw one, or its rewrite). */
async function usedCaption(g: Gen) {
  const rj = fileUrl(g, "result.json");
  if (!rj) return undefined;
  try {
    const r = (await (await fetch(rj)).json()) as { messages?: { type: string; data?: { clip?: { caption?: string } } }[] };
    return r.messages?.find((m) => m.type === "clip_generated")?.data?.clip?.caption;
  } catch {
    return undefined;
  }
}

export const reactorProvider: VideoProvider = {
  id: "reactor",
  ready: () => Boolean(key()),
  note: () => (key() ? `FastPAN2 on Reactor (${MODEL()})` : "REACTOR_API_KEY is not set"),

  async start(input) {
    const fileRes = await call("/files", {
      method: "POST",
      body: JSON.stringify({ name: "frame.png", size: input.firstFramePng.length, mime_type: "image/png" }),
    });
    const file = (await fileRes.json()) as { file_id: string; presigned_url: string };
    const put = await fetch(file.presigned_url, { method: "PUT", headers: { "Content-Type": "image/png" }, body: new Uint8Array(input.firstFramePng) });
    if (!put.ok) throw new Error(`Frame upload failed (${put.status}).`);

    const raw = input.prompt.prompt_mode === "raw";
    const prompt = raw ? JSON.stringify(input.prompt.caption) : input.prompt.plain_prompt || "Continue the play naturally.";
    const seconds = Math.min(20, Math.max(5, Math.round(input.durationSec)));
    const genRes = await call("/generations", {
      method: "POST",
      body: JSON.stringify({
        model: MODEL(),
        input: { prompt, prompt_mode: raw ? "raw" : "rewrite", seconds, seed: input.seed, starting_frame: file.file_id },
      }),
    });
    const { id } = (await genRes.json()) as { id: string };
    return { status: "running", remoteId: id };
  },

  async poll(id): Promise<RenderStatus> {
    const g = await getGen(id);
    if (g.status === "failed") return { status: "failed", error: `FastPAN2 generation failed: ${g.error?.code ?? ""} ${g.error?.message ?? ""}`.trim() };
    if (g.status !== "succeeded") return { status: g.status };
    if (!fileUrl(g, "output.mp4")) return { status: "failed", error: "Reactor returned no output.mp4" };
    // Reactor's download links expire after a few minutes, so the player gets a stable
    // URL of ours that resolves a fresh link on every request.
    return { status: "succeeded", videoUrl: `/api/render/${encodeURIComponent(id)}/video`, usedCaption: await usedCaption(g) };
  },

  async videoUrl(id) {
    const url = fileUrl(await getGen(id), "output.mp4");
    if (!url) throw new Error("Clip not available");
    return url;
  },
};
