"use client";

import { captureContextFrames, captureFrames } from "./frame";
import { useStore, videoRef } from "./store";
import type { Outcome, PromptPackage, ProviderId, Scenario } from "./types";

/**
 * The generation pipeline runs from the browser in three stateless steps, so it
 * works on serverless hosts: /api/analyze (vision model) -> /api/render (start
 * the world model) -> /api/render/[id] (poll). Frame data stays in memory here
 * so a failed run can be retried, or branched into another outcome, without re-capturing.
 */
type Payload = { vision: FormData; modelFrame: Blob };
const payloads = new Map<string, Payload>();

export async function generateScenario(): Promise<string> {
  const s = useStore.getState();
  const v = videoRef.current;
  if (!v) throw new Error("No video loaded");
  if (!v.paused) v.pause();

  const frames = await captureFrames(v, s.annotations);
  // Two earlier frames let the vision model read direction and speed of play.
  const context = s.videoUrl ? await captureContextFrames(s.videoUrl, v.currentTime, [-1, -0.5]).catch(() => []) : [];
  const scenario: Scenario = {
    id: crypto.randomUUID(),
    name: s.draft.name.trim() || "Alternative",
    decisionTime: v.currentTime,
    actionType: s.draft.actionType,
    instructions: s.draft.instructions.trim(),
    durationSec: s.draft.durationSec,
    annotations: s.annotations,
    status: "queued",
    createdAt: Date.now(),
    color: s.nextColor(),
  };

  const vision = new FormData();
  vision.set("cleanFrame", frames.cleanBlob, "clean.jpg");
  vision.set("annotatedFrame", frames.annotatedBlob, "annotated.jpg");
  for (const c of context) vision.set(`context_${c.offsetSec}`, c.blob, `context_${c.offsetSec}.jpg`);
  vision.set("annotations", JSON.stringify(scenario.annotations));
  vision.set("instructions", scenario.instructions);
  vision.set("actionType", scenario.actionType);
  vision.set("durationSec", String(scenario.durationSec));
  payloads.set(scenario.id, { vision, modelFrame: frames.modelBlob });

  useStore.getState().addScenario(scenario);
  void run(scenario.id);
  return scenario.id;
}

/** Branch a scenario into one of its possible outcomes: same frame and drawing, different result. */
export function simulateOutcome(fromId: string, outcome: Outcome) {
  const st = useStore.getState();
  const from = st.scenarios.find((x) => x.id === fromId);
  const base = payloads.get(fromId);
  if (!from || !base) throw new Error("Frame data is gone after a page reload. Go back to the decision point and generate again.");
  const vision = new FormData();
  for (const [k, v] of base.vision.entries()) if (k !== "outcome") vision.append(k, v);
  const label = `${outcome.label}: ${outcome.description}`;
  vision.set("outcome", label);
  const scenario: Scenario = {
    ...from,
    id: crypto.randomUUID(),
    name: outcome.label,
    outcome: label,
    status: "queued",
    stage: undefined,
    renderId: undefined,
    prompt: undefined,
    videoUrl: undefined,
    error: undefined,
    createdAt: Date.now(),
    color: st.nextColor(),
  };
  payloads.set(scenario.id, { vision, modelFrame: base.modelFrame });
  st.addScenario(scenario);
  void run(scenario.id);
  return scenario.id;
}

/** Retry a failed scenario. Optionally with a coach-edited prompt (skips the vision step). */
export async function retryScenario(id: string, promptOverride?: PromptPackage) {
  if (!payloads.has(id)) {
    useStore.getState().patchScenario(id, {
      status: "failed",
      error: "Frame data is gone after a page reload. Go back to the decision point and generate again.",
    });
    return;
  }
  useStore.getState().patchScenario(id, { status: "queued", error: undefined, videoUrl: undefined, renderId: undefined });
  await run(id, promptOverride);
}

async function json<T>(res: Response): Promise<T> {
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(res.ok ? "Unexpected server response" : `Server error ${res.status}${res.status === 504 ? " (timed out)" : ""}`);
  }
  if (!res.ok) throw new Error((body as { error?: string }).error || `Server error ${res.status}`);
  return body as T;
}

async function run(id: string, promptOverride?: PromptPackage) {
  const patch = useStore.getState().patchScenario;
  const p = payloads.get(id)!;
  const sc = () => useStore.getState().scenarios.find((x) => x.id === id)!;
  try {
    // 1. Read the play (or use the coach-edited caption).
    let prompt = promptOverride;
    if (!prompt) {
      patch(id, { status: "analyzing", stage: "Reading the play: players, ball, possible outcomes" });
      prompt = await json<PromptPackage>(await fetch("/api/analyze", { method: "POST", body: p.vision }));
    }
    patch(id, { prompt, status: "generating", stage: "Sending the clean frame to FastPAN2" });

    // 2. Start the world model.
    const form = new FormData();
    form.set("modelFrame", p.modelFrame, "model.png");
    form.set("prompt", JSON.stringify(prompt));
    form.set("durationSec", String(sc().durationSec));
    form.set("seed", "1234");
    form.set("actionType", sc().actionType);
    const start = await json<{ status: string; videoUrl?: string; remoteId?: string; usedCaption?: string; provider: ProviderId }>(
      await fetch("/api/render", { method: "POST", body: form }),
    );
    patch(id, { provider: start.provider });
    if (start.status === "succeeded") return finish(id, start.videoUrl!, prompt, start.usedCaption);
    patch(id, { renderId: start.remoteId, stage: "Queued on FastPAN2" });
    await pollRender(id, start.remoteId!, prompt);
  } catch (err) {
    patch(id, { status: "failed", stage: "Failed", error: err instanceof Error ? err.message : String(err) });
  }
}

async function pollRender(id: string, renderId: string, prompt: PromptPackage) {
  const patch = useStore.getState().patchScenario;
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2500));
    const s = await json<{ status: string; videoUrl?: string; usedCaption?: string; error?: string }>(await fetch(`/api/render/${encodeURIComponent(renderId)}`));
    if (s.status === "running") patch(id, { stage: "FastPAN2 is rendering the alternative" });
    if (s.status === "failed") throw new Error(s.error || "Generation failed");
    if (s.status === "succeeded") return finish(id, s.videoUrl!, prompt, s.usedCaption);
  }
  throw new Error("FastPAN2 did not finish within 10 minutes.");
}

function finish(id: string, videoUrl: string, prompt: PromptPackage, usedCaption?: string) {
  // In rewrite mode FastPAN2 wrote its own caption: show that one.
  if (usedCaption && prompt.prompt_mode === "rewrite") {
    try {
      prompt = { ...prompt, caption: JSON.parse(usedCaption) };
    } catch {}
  }
  useStore.getState().patchScenario(id, { status: "succeeded", stage: "Done", videoUrl, prompt });
  const st = useStore.getState();
  if (st.mode === "edit") st.openCompare(id);
}
