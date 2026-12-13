import type { VideoProvider } from "./types";

/**
 * Demo mode: plays prerecorded placeholder clips that ship with the repo. They
 * are NOT world-model output and every surface that shows them says so.
 */
const CLIPS: Record<string, string> = {
  pass: "/demo/alt-pass.mp4",
  through_ball: "/demo/alt-pass.mp4",
  cross: "/demo/alt-pass.mp4",
  dribble: "/demo/alt-drive.mp4",
  run: "/demo/alt-drive.mp4",
  shot: "/demo/alt-drive.mp4",
  switch_play: "/demo/alt-reset.mp4",
};

export const demoProvider: VideoProvider = {
  id: "demo",
  ready: () => true,
  note: () => "Demo mode: prerecorded placeholder clips, not AI output",
  async start(input) {
    await new Promise((r) => setTimeout(r, 1500));
    return { status: "succeeded", videoUrl: CLIPS[input.actionType] ?? "/demo/alt-reset.mp4" };
  },
};
