import type { Annotation } from "./types";
import { drawAnnotations2D } from "./draw";

const MODEL_W = 1248;
const MODEL_H = 704;
const VISION_MAX = 1568; // keep the vision payload modest

/** PNG for the world-model frame (lossless); JPEG for vision inputs, to stay under serverless upload limits. */
const toBlob = (c: HTMLCanvasElement, type: "image/png" | "image/jpeg" = "image/png") =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Frame encode failed"))), type, 0.9));

/**
 * Captures the paused frame three ways:
 *  - clean: native resolution (capped), no annotations. Vision model input.
 *  - model: clean frame center-cropped and scaled to 1248x704, the FastPAN2 resolution. World-model first frame.
 *  - annotated: clean + coach drawing. Vision model input only, never sent to the world model.
 */
export async function captureFrames(video: HTMLVideoElement, annotations: Annotation[]) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error("Video has no decoded frame yet");
  const k = Math.min(1, VISION_MAX / Math.max(vw, vh));
  const w = Math.round(vw * k);
  const h = Math.round(vh * k);

  const clean = document.createElement("canvas");
  clean.width = w;
  clean.height = h;
  clean.getContext("2d")!.drawImage(video, 0, 0, w, h);

  const annotated = document.createElement("canvas");
  annotated.width = w;
  annotated.height = h;
  const actx = annotated.getContext("2d")!;
  actx.drawImage(clean, 0, 0);
  drawAnnotations2D(actx, annotations, w, h);

  const model = document.createElement("canvas");
  model.width = MODEL_W;
  model.height = MODEL_H;
  const target = MODEL_W / MODEL_H;
  let sw = vw;
  let sh = vw / target;
  if (sh > vh) {
    sh = vh;
    sw = vh * target;
  }
  const mctx = model.getContext("2d")!;
  mctx.imageSmoothingQuality = "high";
  mctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, MODEL_W, MODEL_H);

  const [cleanBlob, annotatedBlob, modelBlob] = await Promise.all([toBlob(clean, "image/jpeg"), toBlob(annotated, "image/jpeg"), toBlob(model)]);
  return { cleanBlob, annotatedBlob, modelBlob, annotatedPreview: annotated.toDataURL("image/jpeg", 0.7) };
}

/** Grabs N evenly spaced thumbnails using a throwaway video element. */
const thumbCache = new Map<string, Promise<string[]>>();
export function makeThumbnails(url: string, count: number, height = 56): Promise<string[]> {
  const key = `${url}|${count}|${height}`;
  if (!thumbCache.has(key)) thumbCache.set(key, renderThumbnails(url, count, height).catch((e) => { thumbCache.delete(key); throw e; }));
  return thumbCache.get(key)!;
}

async function renderThumbnails(url: string, count: number, height: number): Promise<string[]> {
  const v = document.createElement("video");
  v.src = url;
  v.muted = true;
  v.preload = "auto";
  v.crossOrigin = "anonymous";
  await new Promise<void>((res, rej) => {
    v.onloadeddata = () => res();
    v.onerror = () => rej(new Error("thumb load failed"));
  });
  const w = Math.round((v.videoWidth / v.videoHeight) * height);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = height;
  const ctx = c.getContext("2d")!;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count) * v.duration;
    await new Promise<void>((res) => {
      v.onseeked = () => res();
      v.currentTime = t;
    });
    ctx.drawImage(v, 0, 0, w, height);
    out.push(c.toDataURL("image/jpeg", 0.6));
  }
  v.removeAttribute("src");
  v.load();
  return out;
}

/** PNG frames at decisionTime + offset (negative offsets = before the pause), for motion context. */
export async function captureContextFrames(url: string, decisionTime: number, offsets: number[], maxSide = 1024) {
  const wanted = offsets.filter((o) => decisionTime + o >= 0);
  if (!wanted.length) return [];
  const v = document.createElement("video");
  v.src = url;
  v.muted = true;
  v.preload = "auto";
  await new Promise<void>((res, rej) => {
    v.onloadeddata = () => res();
    v.onerror = () => rej(new Error("context frame load failed"));
  });
  const k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * k);
  c.height = Math.round(v.videoHeight * k);
  const ctx = c.getContext("2d")!;
  const out: { offsetSec: number; blob: Blob }[] = [];
  for (const o of wanted) {
    await new Promise<void>((res) => {
      v.onseeked = () => res();
      v.currentTime = decisionTime + o;
    });
    ctx.drawImage(v, 0, 0, c.width, c.height);
    out.push({ offsetSec: o, blob: await toBlob(c, "image/jpeg") });
  }
  v.removeAttribute("src");
  v.load();
  return out;
}
