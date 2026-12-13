"use client";

import { captureContextFrames, captureFrames } from "./frame";
import { useStore, videoRef } from "./store";
import type { JobState, Outcome, PromptPackage, Scenario } from "./types";

/** Per-scenario frame payload kept in memory so a failed run can be retried without re-capturing. */
const payloads = new Map<string, FormData>();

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

  const form = new FormData();
  form.set("cleanFrame", frames.cleanBlob, "clean.png");
  form.set("modelFrame", frames.modelBlob, "model.png");
  form.set("annotatedFrame", frames.annotatedBlob, "annotated.png");
  for (const c of context) form.set(`context_${c.offsetSec}`, c.blob, `context_${c.offsetSec}.png`);
  form.set("annotations", JSON.stringify(scenario.annotations));
  form.set("instructions", scenario.instructions);
  form.set("actionType", scenario.actionType);
  form.set("durationSec", String(scenario.durationSec));
  form.set("seed", "1234");
  payloads.set(scenario.id, form);

  useStore.getState().addScenario(scenario);
  void submit(scenario.id);
  return scenario.id;
}

/** Branch a scenario into one of its possible outcomes: same frame and drawing, different result. */
export function simulateOutcome(fromId: string, outcome: Outcome) {
  const st = useStore.getState();
  const from = st.scenarios.find((x) => x.id === fromId);
  const base = payloads.get(fromId);
  if (!from || !base) throw new Error("Frame data is gone after a page reload. Go back to the decision point and generate again.");
  const form = new FormData();
  for (const [k, v] of base.entries()) if (k !== "promptOverride" && k !== "outcome") form.append(k, v);
  const label = `${outcome.label}: ${outcome.description}`;
  form.set("outcome", label);
  const scenario: Scenario = {
    ...from,
    id: crypto.randomUUID(),
    name: outcome.label,
    outcome: label,
    status: "queued",
    stage: undefined,
    jobId: undefined,
    prompt: undefined,
    videoUrl: undefined,
    error: undefined,
    createdAt: Date.now(),
    color: st.nextColor(),
  };
  payloads.set(scenario.id, form);
  st.addScenario(scenario);
  void submit(scenario.id);
  return scenario.id;
}

/** Retry a failed scenario. Optionally with a coach-edited prompt (skips the vision step). */
export async function retryScenario(id: string, promptOverride?: PromptPackage) {
  const form = payloads.get(id);
  if (!form) {
    useStore.getState().patchScenario(id, {
      status: "failed",
      error: "Frame data is gone after a page reload. Go back to the decision point and generate again.",
    });
    return;
  }
  if (promptOverride) form.set("promptOverride", JSON.stringify(promptOverride));
  else form.delete("promptOverride");
  useStore.getState().patchScenario(id, { status: "queued", error: undefined });
  await submit(id);
}

async function submit(id: string) {
  const patch = useStore.getState().patchScenario;
  try {
    const res = await fetch("/api/generate", { method: "POST", body: payloads.get(id)! });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || `Generate failed (${res.status})`);
    patch(id, { jobId: body.jobId });
    await poll(id, body.jobId);
  } catch (err) {
    patch(id, { status: "failed", error: err instanceof Error ? err.message : String(err) });
  }
}

async function poll(id: string, jobId: string) {
  const patch = useStore.getState().patchScenario;
  for (;;) {
    await new Promise((r) => setTimeout(r, 900));
    const res = await fetch(`/api/jobs/${jobId}`);
    if (!res.ok) throw new Error((await res.json()).error || "Job lookup failed");
    const job = (await res.json()) as JobState;
    patch(id, { status: job.status, stage: job.stage, prompt: job.prompt, provider: job.provider });
    if (job.status === "succeeded") {
      patch(id, { videoUrl: job.videoUrl });
      const st = useStore.getState();
      if (st.mode === "edit") st.openCompare(id);
      return;
    }
    if (job.status === "failed") {
      patch(id, { error: job.error });
      return;
    }
  }
}
