"use client";

import { Circle, Eraser, MousePointerClick, MoveUpRight, PenLine, Redo2, Spline, Square, Trash2, Undo2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { ToolId } from "@/lib/types";
import { IconButton } from "./primitives";

export const TOOLS: { id: ToolId; label: string; key: string; icon: React.ReactNode; swatch?: string }[] = [
  { id: "select", label: "Select player", key: "V", icon: <MousePointerClick className="size-4" />, swatch: "#c6f432" },
  { id: "move", label: "Movement arrow", key: "M", icon: <Spline className="size-4" />, swatch: "#c6f432" },
  { id: "pass", label: "Passing arrow", key: "P", icon: <MoveUpRight className="size-4" />, swatch: "#ffd23f" },
  { id: "circle", label: "Highlight opponent", key: "C", icon: <Circle className="size-4" />, swatch: "#ff5a52" },
  { id: "zone", label: "Tactical zone", key: "Z", icon: <Square className="size-4" />, swatch: "#5ab4ff" },
  { id: "freehand", label: "Freehand", key: "F", icon: <PenLine className="size-4" />, swatch: "#ffffff" },
  { id: "eraser", label: "Eraser", key: "E", icon: <Eraser className="size-4" /> },
];

export function Toolbar() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const clear = useStore((s) => s.clearAnnotations);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const hasAnn = useStore((s) => s.annotations.length > 0);
  const disabled = useStore((s) => !s.videoUrl);

  return (
    <aside className="flex w-11 shrink-0 flex-col items-center gap-0.5 border-r border-border bg-[var(--panel)] py-2">
      {TOOLS.map((t) => (
        <div key={t.id} className="relative">
          <IconButton label={t.label} shortcut={t.key} active={tool === t.id} disabled={disabled} onClick={() => setTool(t.id)}>
            {t.icon}
          </IconButton>
          {t.swatch && <span className="pointer-events-none absolute right-1 bottom-1 size-1 rounded-full" style={{ background: t.swatch }} />}
        </div>
      ))}
      <div className="my-1.5 h-px w-6 bg-border" />
      <IconButton label="Undo" shortcut="⌘Z" onClick={undo} disabled={!canUndo}>
        <Undo2 className="size-4" />
      </IconButton>
      <IconButton label="Redo" shortcut="⇧⌘Z" onClick={redo} disabled={!canRedo}>
        <Redo2 className="size-4" />
      </IconButton>
      <IconButton label="Clear annotations" onClick={clear} disabled={!hasAnn}>
        <Trash2 className="size-4" />
      </IconButton>
    </aside>
  );
}
