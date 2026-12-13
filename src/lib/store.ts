"use client";

import { create } from "zustand";
import type { ActionType, Annotation, Scenario, ServerConfig, ToolId } from "./types";
import { SCENARIO_COLORS } from "./types";

export type Mode = "edit" | "compare";

export interface Draft {
  name: string;
  actionType: ActionType;
  instructions: string;
  durationSec: number;
}

const blankDraft = (n: number): Draft => ({
  name: `Alternative ${String.fromCharCode(65 + (n % 26))}`,
  actionType: "pass",
  instructions: "",
  durationSec: 5,
});

interface State {
  projectId: string;
  projectName: string;
  videoUrl: string | null;
  videoName: string;
  /** Kept so a project with an uploaded file can be saved to IndexedDB. */
  videoBlob: Blob | null;
  isDemo: boolean;
  duration: number;
  fps: number;
  videoSize: { w: number; h: number };
  currentTime: number;
  playing: boolean;
  rate: number;

  tool: ToolId;
  annotations: Annotation[];
  past: Annotation[][];
  future: Annotation[][];

  draft: Draft;
  scenarios: Scenario[];
  activeScenarioId: string | null;
  mode: Mode;
  config: ServerConfig | null;

  set: (p: Partial<State>) => void;
  setTool: (t: ToolId) => void;
  commit: (next: Annotation[]) => void;
  undo: () => void;
  redo: () => void;
  clearAnnotations: () => void;
  setDraft: (p: Partial<Draft>) => void;
  addScenario: (s: Scenario) => void;
  patchScenario: (id: string, p: Partial<Scenario>) => void;
  removeScenario: (id: string) => void;
  openCompare: (id: string) => void;
  branchFrom: (id: string) => void;
  loadVideo: (p: { url: string; name: string; blob: Blob | null; isDemo: boolean; projectId?: string; projectName?: string; scenarios?: Scenario[] }) => void;
  nextColor: () => string;
}

export const useStore = create<State>((set, get) => ({
  projectId: crypto.randomUUID(),
  projectName: "Untitled analysis",
  videoUrl: null,
  videoName: "",
  videoBlob: null,
  isDemo: false,
  duration: 0,
  fps: 24,
  videoSize: { w: 16, h: 9 },
  currentTime: 0,
  playing: false,
  rate: 1,

  tool: "select",
  annotations: [],
  past: [],
  future: [],

  draft: blankDraft(0),
  scenarios: [],
  activeScenarioId: null,
  mode: "edit",
  config: null,

  set: (p) => set(p),
  setTool: (tool) => set({ tool }),
  commit: (next) => set((s) => ({ past: [...s.past.slice(-50), s.annotations], annotations: next, future: [] })),
  undo: () =>
    set((s) => {
      if (!s.past.length) return s;
      return { annotations: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.annotations, ...s.future] };
    }),
  redo: () =>
    set((s) => {
      if (!s.future.length) return s;
      return { annotations: s.future[0], future: s.future.slice(1), past: [...s.past, s.annotations] };
    }),
  clearAnnotations: () => {
    if (get().annotations.length) get().commit([]);
  },
  setDraft: (p) => set((s) => ({ draft: { ...s.draft, ...p } })),
  addScenario: (sc) => set((s) => ({ scenarios: [...s.scenarios, sc], draft: blankDraft(s.scenarios.length + 1) })),
  patchScenario: (id, p) => set((s) => ({ scenarios: s.scenarios.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
  removeScenario: (id) =>
    set((s) => ({
      scenarios: s.scenarios.filter((x) => x.id !== id),
      activeScenarioId: s.activeScenarioId === id ? null : s.activeScenarioId,
      mode: s.activeScenarioId === id ? "edit" : s.mode,
    })),
  openCompare: (id) => set({ activeScenarioId: id, mode: "compare", playing: false }),
  /** Back to the decision point of a scenario, with its drawing, to make a sibling branch. */
  branchFrom: (id) => {
    const sc = get().scenarios.find((x) => x.id === id);
    if (!sc) return;
    set((s) => ({
      mode: "edit",
      currentTime: sc.decisionTime,
      annotations: sc.annotations,
      past: [...s.past, s.annotations],
      future: [],
      draft: { ...blankDraft(s.scenarios.length), actionType: sc.actionType, durationSec: sc.durationSec },
    }));
  },
  loadVideo: ({ url, name, blob, isDemo, projectId, projectName, scenarios }) =>
    set({
      videoUrl: url,
      videoName: name,
      videoBlob: blob,
      isDemo,
      projectId: projectId ?? crypto.randomUUID(),
      projectName: projectName ?? name.replace(/\.[^.]+$/, ""),
      scenarios: scenarios ?? [],
      annotations: [],
      past: [],
      future: [],
      currentTime: 0,
      duration: 0,
      playing: false,
      mode: "edit",
      activeScenarioId: null,
      draft: blankDraft(scenarios?.length ?? 0),
    }),
  nextColor: () => SCENARIO_COLORS[get().scenarios.length % SCENARIO_COLORS.length],
}));

/** The single editor <video>. Registered by the workspace, used by timeline/frame capture. */
export const videoRef: { current: HTMLVideoElement | null } = { current: null };

export function seek(t: number) {
  const v = videoRef.current;
  const { duration } = useStore.getState();
  const clamped = Math.max(0, Math.min(duration || t, t));
  if (v) v.currentTime = clamped;
  useStore.setState({ currentTime: clamped });
}

export function stepFrames(n: number) {
  const v = videoRef.current;
  if (v && !v.paused) v.pause();
  seek(useStore.getState().currentTime + n / useStore.getState().fps);
}

export function togglePlay() {
  const v = videoRef.current;
  if (!v) return;
  if (v.paused) void v.play();
  else v.pause();
}
