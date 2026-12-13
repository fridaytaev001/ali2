import path from "node:path";
import { PUBLIC_DIR, exists } from "../storage";
import type { VideoProvider } from "./types";

/**
 * Demo mode: plays prerecorded placeholder clips that ship with the repo. They
 * are NOT world-model output and every surface that shows them says so.
 */
const CLIPS: Record<string, string> = {
  pass: "demo/alt-pass.mp4",
  through_ball: "demo/alt-pass.mp4",
  cross: "demo/alt-pass.mp4",
  dribble: "demo/alt-drive.mp4",
  run: "demo/alt-drive.mp4",
  shot: "demo/alt-drive.mp4",
  switch_play: "demo/alt-reset.mp4",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const demoProvider: VideoProvider = {
  id: "demo",
  ready: () => true,
  note: () => "Demo mode: prerecorded placeholder clips, not AI output",
  async generate(input, onStage) {
    onStage("Loading prerecorded demo clip");
    await sleep(1800);
    const rel = CLIPS[input.actionType] ?? "demo/alt-reset.mp4";
    const abs = path.join(/*turbopackIgnore: true*/ PUBLIC_DIR, rel);
    if (!(await exists(abs))) throw new Error(`Demo clip missing: public/${rel}. Run npm run demo:assets.`);
    return { videoPath: abs };
  },
};
