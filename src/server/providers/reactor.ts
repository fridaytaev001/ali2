import fs from "node:fs/promises";
import { genPath } from "../storage";
import type { VideoProvider } from "./types";

/**
 * Reactor Clip Generation HTTP API (docs.reactor.inc/generations/api-reference):
 *   POST /files -> PUT presigned_url -> POST /generations -> poll GET /generations/{id}
 *   -> download files[name=output.mp4].url
 * Reactor's public model list does not include FastPAN2 as of this build, so the
 * model slug and the name of the first-frame input field come from env. Fill
 * them in from the model's own Reactor page if the hackathon exposes one.
 */
const API = () => (process.env.REACTOR_BASE_URL || "https://api.reactor.inc").replace(/\/$/, "");
const key = () => process.env.REACTOR_API_KEY || "";

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key()}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Reactor ${init.method || "GET"} ${path} -> ${res.status}: ${body.slice(0, 300)}`);
  }
  return res;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const reactorProvider: VideoProvider = {
  id: "reactor",
  ready: () => Boolean(key() && process.env.REACTOR_MODEL && process.env.REACTOR_IMAGE_FIELD),
  note: () =>
    !key()
      ? "REACTOR_API_KEY is not set"
      : !process.env.REACTOR_MODEL
        ? "REACTOR_MODEL is not set"
        : !process.env.REACTOR_IMAGE_FIELD
          ? "REACTOR_IMAGE_FIELD is not set"
          : `Reactor ${process.env.REACTOR_MODEL}`,
  async generate(input, onStage) {
    onStage("Uploading first frame");
    const fileRes = await call("/files", {
      method: "POST",
      body: JSON.stringify({ name: "frame.png", size: input.firstFramePng.length, mime_type: "image/png" }),
    });
    const file = (await fileRes.json()) as { file_id: string; presigned_url: string };
    const put = await fetch(file.presigned_url, {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: new Uint8Array(input.firstFramePng),
    });
    if (!put.ok) throw new Error(`Upload to presigned URL failed: ${put.status}`);

    const extra = process.env.REACTOR_EXTRA_INPUT ? JSON.parse(process.env.REACTOR_EXTRA_INPUT) : {};
    const genRes = await call("/generations", {
      method: "POST",
      body: JSON.stringify({
        model: process.env.REACTOR_MODEL,
        input: {
          prompt: JSON.stringify(input.prompt.caption),
          seconds: input.durationSec,
          [process.env.REACTOR_IMAGE_FIELD!]: file.file_id,
          ...extra,
        },
      }),
    });
    const gen = (await genRes.json()) as { id: string };

    onStage("Queued on Reactor");
    const deadline = Date.now() + 15 * 60_000;
    while (Date.now() < deadline) {
      const res = await call(`/generations/${gen.id}`);
      const g = (await res.json()) as {
        status: string;
        files?: { name: string; url: string }[] | null;
        error?: { code: string; message: string };
      };
      if (g.status === "running") onStage("Rendering on Reactor");
      if (g.status === "succeeded") {
        const mp4 = g.files?.find((f) => f.name === "output.mp4");
        if (!mp4) throw new Error("Reactor returned no output.mp4");
        onStage("Downloading clip");
        const dl = await fetch(mp4.url);
        if (!dl.ok) throw new Error(`Download failed: ${dl.status}`);
        const out = genPath(`${input.jobId}.mp4`);
        await fs.writeFile(out, Buffer.from(await dl.arrayBuffer()));
        return { videoPath: out };
      }
      if (g.status === "failed") {
        throw new Error(`Reactor generation failed: ${g.error?.code ?? ""} ${g.error?.message ?? ""}`.trim());
      }
      const retry = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retry) && retry > 0 ? retry * 1000 : 5000);
    }
    throw new Error("Reactor generation timed out after 15 minutes");
  },
};
