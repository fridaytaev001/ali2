import type { PromptPackage, ProviderId } from "@/lib/types";

export interface RenderInput {
  /** Clean first frame, already resized to the model resolution (PNG). */
  firstFramePng: Buffer;
  prompt: PromptPackage;
  durationSec: number;
  seed: number;
  /** Optional hint for demo playback (e.g. "pass", "dribble"). */
  actionType: string;
}

/** A render either finishes inside the request or continues remotely and is polled by id. */
export type RenderStart =
  | { status: "succeeded"; videoUrl: string; usedCaption?: string }
  | { status: "running"; remoteId: string };

export interface RenderStatus {
  status: "queued" | "running" | "succeeded" | "failed";
  videoUrl?: string;
  /** The caption the world model actually used (our raw caption, or its own rewrite). */
  usedCaption?: string;
  error?: string;
}

/**
 * One interface per inference backend. Stateless: nothing is kept in server
 * memory or on disk between requests, so it runs on serverless hosts (Vercel).
 */
export interface VideoProvider {
  id: ProviderId;
  ready(): boolean;
  note(): string;
  start(input: RenderInput): Promise<RenderStart>;
  poll?(remoteId: string): Promise<RenderStatus>;
  /** A fresh, short-lived download URL for a finished remote render. */
  videoUrl?(remoteId: string): Promise<string>;
}

/** PAN 2 frame count rule from the FastPAN2 model card: 4 * ceil(s * 24 / 4) + 1. */
export function framesFor(seconds: number) {
  return 4 * Math.ceil((seconds * 24) / 4) + 1;
}

export const MODEL_WIDTH = 1248;
export const MODEL_HEIGHT = 704;
