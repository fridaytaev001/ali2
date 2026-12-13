import fs from "node:fs/promises";
import { genPath } from "../storage";
import type { VideoProvider } from "./types";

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Gen = {
  status: "queued" | "running" | "succeeded" | "failed";
  files?: { name: string; url: string }[] | null;
  error?: { code: string; message: string } | null;
};

export const reactorProvider: VideoProvider = {
  id: "reactor",
  ready: () => Boolean(key()),
  note: () => (key() ? `FastPAN2 on Reactor (${MODEL()})` : "REACTOR_API_KEY is not set"),
  async generate(input, onStage) {
    onStage("Uploading the clean frame to Reactor");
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

    onStage("Submitting to FastPAN2");
    const genRes = await call("/generations", {
      method: "POST",
      body: JSON.stringify({
        model: MODEL(),
        input: { prompt, prompt_mode: raw ? "raw" : "rewrite", seconds, seed: input.seed, starting_frame: file.file_id },
      }),
    });
    const { id } = (await genRes.json()) as { id: string };

    const deadline = Date.now() + 10 * 60_000;
    let running = false;
    onStage("Queued on Reactor");
    while (Date.now() < deadline) {
      const res = await call(`/generations/${id}`);
      const g = (await res.json()) as Gen;
      if (g.status === "running" && !running) {
        running = true;
        onStage("FastPAN2 is rendering the alternative");
      }
      if (g.status === "succeeded") {
        const get = (n: string) => g.files?.find((f) => f.name === n)?.url;
        const mp4 = get("output.mp4");
        if (!mp4) throw new Error("Reactor returned no output.mp4");
        onStage("Downloading the clip");
        const dl = await fetch(mp4);
        if (!dl.ok) throw new Error(`Clip download failed (${dl.status}).`);
        const out = genPath(`${input.jobId}.mp4`);
        await fs.writeFile(out, Buffer.from(await dl.arrayBuffer()));

        // result.json holds the caption FastPAN2 actually used (our raw one, or its rewrite).
        let usedCaption: string | undefined;
        let rewriteStatus: string | undefined;
        const rj = get("result.json");
        if (rj) {
          try {
            const r = (await (await fetch(rj)).json()) as { messages?: { type: string; data?: { clip?: { caption?: string; rewrite_status?: string } } }[] };
            const clip = r.messages?.find((m) => m.type === "clip_generated")?.data?.clip;
            usedCaption = clip?.caption;
            rewriteStatus = clip?.rewrite_status;
          } catch {}
        }
        return { videoPath: out, usedCaption, rewriteStatus, remoteId: id };
      }
      if (g.status === "failed") throw new Error(`FastPAN2 generation failed: ${g.error?.code ?? ""} ${g.error?.message ?? ""}`.trim());
      const retry = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retry) && retry > 0 ? retry * 1000 : 3000);
    }
    throw new Error("FastPAN2 generation timed out after 10 minutes.");
  },
};
