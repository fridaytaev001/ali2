import type { PromptPackage, ProviderId } from "@/lib/types";

export interface GenerateInput {
  jobId: string;
  /** Clean first frame, already resized to the model resolution (PNG). */
  firstFramePng: Buffer;
  prompt: PromptPackage;
  durationSec: number;
  seed: number;
  /** Optional hint for demo playback (e.g. "pass", "drive", "reset"). */
  actionType: string;
}

export interface GenerateOutput {
  /** Absolute path of the finished MP4 on this server. */
  videoPath: string;
  /** The caption the world model actually used, if the backend reports it. */
  usedCaption?: string;
  rewriteStatus?: string;
  remoteId?: string;
}

/**
 * One interface per inference backend. Add a new backend by implementing this
 * and registering it in providers/index.ts. Everything else stays the same.
 */
export interface VideoProvider {
  id: ProviderId;
  /** Is it configured well enough to try? */
  ready(): boolean;
  /** One line for the UI status pill. */
  note(): string;
  generate(input: GenerateInput, onStage: (stage: string) => void): Promise<GenerateOutput>;
}

/** PAN 2 frame count rule from the FastPAN2 model card: 4 * ceil(s * 24 / 4) + 1. */
export function framesFor(seconds: number) {
  return 4 * Math.ceil((seconds * 24) / 4) + 1;
}

export const MODEL_WIDTH = 1248;
export const MODEL_HEIGHT = 704;
