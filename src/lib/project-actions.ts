"use client";

import { useStore } from "./store";
import { getProject, saveProject } from "./projects";

export const DEMO_URL = "/demo/original.mp4";

export function openDemo() {
  useStore.getState().loadVideo({ url: DEMO_URL, name: "Sample: contested pull-up, Q4 1:12", blob: null, isDemo: true, projectName: "Sample: Q4 1:12 possession" });
}

export function openFile(file: File) {
  const prev = useStore.getState().videoUrl;
  if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
  useStore.getState().loadVideo({ url: URL.createObjectURL(file), name: file.name, blob: file, isDemo: false });
}

export async function openSaved(id: string) {
  const p = await getProject(id);
  if (!p) throw new Error("Project not found");
  const url = p.isDemo ? p.demoUrl || DEMO_URL : p.videoBlob ? URL.createObjectURL(p.videoBlob) : null;
  if (!url) throw new Error("This project's video is missing");
  useStore.getState().loadVideo({
    url,
    name: p.videoName,
    blob: p.videoBlob ?? null,
    isDemo: p.isDemo,
    projectId: p.id,
    projectName: p.name,
    // In-flight jobs do not survive a reload.
    scenarios: p.scenarios.map((s) =>
      s.status === "succeeded" || s.status === "failed" ? s : { ...s, status: "failed", error: "Interrupted by a page reload. Branch again from this point." },
    ),
  });
}

/** Debounced autosave of the current project to IndexedDB. */
let timer: ReturnType<typeof setTimeout> | undefined;
export function scheduleSave() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const s = useStore.getState();
    if (!s.videoUrl) return;
    void saveProject({
      id: s.projectId,
      name: s.projectName,
      videoName: s.videoName,
      isDemo: s.isDemo,
      demoUrl: s.isDemo ? s.videoUrl : undefined,
      videoBlob: s.videoBlob ?? undefined,
      scenarios: s.scenarios,
      updatedAt: Date.now(),
    }).catch(() => {});
  }, 800);
}
