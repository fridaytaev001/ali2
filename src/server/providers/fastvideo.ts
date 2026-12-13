import fs from "node:fs/promises";
import { genPath } from "../storage";
import { framesFor, MODEL_HEIGHT, MODEL_WIDTH, type VideoProvider } from "./types";

/**
 * Self-hosted FastPAN2 through FastVideo. FastPAN2 has no hosted API; IFM ships
 * weights that run in FastVideo on Blackwell GPUs. `server/fastpan2_server.py`
 * wraps FastVideo's documented VideoGenerator.generate_video() behind a small
 * HTTP route, and this provider calls it. Point FASTPAN2_URL at that server.
 */
export const fastvideoProvider: VideoProvider = {
  id: "fastvideo",
  ready: () => Boolean(process.env.FASTPAN2_URL),
  note: () =>
    process.env.FASTPAN2_URL
      ? `FastPAN2 via FastVideo at ${new URL(process.env.FASTPAN2_URL).host}`
      : "FASTPAN2_URL is not set",
  async generate(input, onStage) {
    const base = process.env.FASTPAN2_URL!.replace(/\/$/, "");
    const form = new FormData();
    form.set("prompt", JSON.stringify(input.prompt.caption));
    form.set("num_frames", String(framesFor(input.durationSec)));
    form.set("height", String(MODEL_HEIGHT));
    form.set("width", String(MODEL_WIDTH));
    form.set("seed", String(input.seed));
    form.set("image", new Blob([new Uint8Array(input.firstFramePng)], { type: "image/png" }), "frame.png");

    onStage("Rendering with FastPAN2");
    const headers: Record<string, string> = {};
    if (process.env.FASTPAN2_TOKEN) headers.Authorization = `Bearer ${process.env.FASTPAN2_TOKEN}`;
    const res = await fetch(`${base}/generate`, {
      method: "POST",
      body: form,
      headers,
      signal: AbortSignal.timeout(15 * 60_000),
    }).catch((err: Error & { cause?: { code?: string } }) => {
      const why = err.name === "TimeoutError" ? "timed out after 15 minutes" : err.cause?.code || err.message;
      throw new Error(`Could not reach the FastPAN2 server at ${new URL(base).host} (${why}). Check FASTPAN2_URL and that the GPU box is up.`);
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`FastPAN2 server returned ${res.status}: ${text.slice(0, 300)}`);
    }
    const out = genPath(`${input.jobId}.mp4`);
    await fs.writeFile(out, Buffer.from(await res.arrayBuffer()));
    return { videoPath: out };
  },
};
