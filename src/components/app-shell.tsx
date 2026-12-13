"use client";

import { useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import { openDemo, openFile, scheduleSave } from "@/lib/project-actions";
import { stepFrames, togglePlay } from "@/lib/store";
import type { ServerConfig } from "@/lib/types";
import { TopBar } from "./top-bar";
import { Toolbar, TOOLS } from "./workspace/toolbar";
import { VideoStage } from "./workspace/video-stage";
import { Transport } from "./workspace/transport";
import { Timeline } from "./workspace/timeline";
import { Inspector } from "./workspace/inspector";
import { CompareView } from "./compare/compare-view";

export function AppShell() {
  const mode = useStore((s) => s.mode);
  const hasVideo = useStore((s) => !!s.videoUrl);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: ServerConfig) => useStore.getState().set({ config: c }))
      .catch(() => {});
    if (!useStore.getState().videoUrl) openDemo();
    // Autosave scenarios, names and video to IndexedDB.
    return useStore.subscribe((s, prev) => {
      if (s.scenarios !== prev.scenarios || s.projectName !== prev.projectName || s.videoUrl !== prev.videoUrl) scheduleSave();
    });
  }, []);

  // Editor shortcuts.
  useEffect(() => {
    if (mode !== "edit") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      const st = useStore.getState();
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") stepFrames(e.shiftKey ? -10 : -1);
      else if (e.key === "ArrowRight") stepFrames(e.shiftKey ? 10 : 1);
      else if (e.key === "Backspace" || e.key === "Delete") st.commit(st.annotations.slice(0, -1));
      else {
        const t = TOOLS.find((x) => x.key.toLowerCase() === k);
        if (t) st.setTool(t.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  return (
    <div
      className="flex h-screen flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files?.[0];
        if (f?.type.startsWith("video/")) openFile(f);
      }}
    >
      <TopBar />
      {mode === "compare" ? (
        <CompareView />
      ) : (
        <div className="flex min-h-0 flex-1">
          <Toolbar />
          <main className="flex min-w-0 flex-1 flex-col">
            <div id="stage" className="flex min-h-0 flex-1 flex-col bg-black">
              {hasVideo ? <VideoStage /> : <div className="flex-1" />}
            </div>
            <Transport stageId="stage" />
            <Timeline />
          </main>
          <Inspector />
        </div>
      )}
      {drag && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-[4px] border border-dashed border-[var(--lime)] px-8 py-6 text-[14px] text-[var(--lime)]">
            <Upload className="size-5" /> Drop a match clip to analyze it
          </div>
        </div>
      )}
    </div>
  );
}
