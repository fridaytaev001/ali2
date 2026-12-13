"use client";

import { useState } from "react";
import { Copy, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { retryScenario } from "@/lib/generate";
import type { PromptPackage, Scenario } from "@/lib/types";
import { SectionLabel } from "../workspace/primitives";

/** Shows exactly what the world model was conditioned on, and lets the coach edit and rerun it. */
export function PromptPanel({ s, onClose }: { s: Scenario; onClose: () => void }) {
  const p = s.prompt;
  const [text, setText] = useState(() => JSON.stringify(p?.caption ?? {}, null, 2));
  const [editing, setEditing] = useState(false);

  const rerun = () => {
    if (!p) return;
    let caption: PromptPackage["caption"];
    try {
      caption = JSON.parse(text);
    } catch {
      toast.error("That is not valid JSON");
      return;
    }
    void retryScenario(s.id, { ...p, caption });
    toast("Regenerating with the edited caption");
    onClose();
  };

  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-l border-border bg-[var(--panel)]">
      <div className="flex h-9 items-center justify-between border-b border-border px-3">
        <span className="text-[12px] font-semibold">PAN 2 conditioning</span>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      {!p ? (
        <div className="p-4 text-[12px] text-muted-foreground">No prompt recorded for this scenario.</div>
      ) : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="space-y-1.5">
            <SectionLabel>Read of the play</SectionLabel>
            <p className="text-[13px] leading-snug">{p.tactical_summary}</p>
            <p className="text-[12px] text-muted-foreground">Selected: {p.selected_player}</p>
            <p className="font-mono text-[10.5px] text-muted-foreground">
              Written by {p.source === "vision" ? p.model : "template (no vision model key)"}
            </p>
          </div>
          <div className="space-y-1.5">
            <SectionLabel
              right={
                <div className="flex gap-2">
                  <button onClick={() => void navigator.clipboard.writeText(text).then(() => toast("Copied"))} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                    <Copy className="size-3" /> Copy
                  </button>
                  <button onClick={() => setEditing((e) => !e)} className="text-[11px] text-muted-foreground hover:text-foreground">
                    {editing ? "Done" : "Edit"}
                  </button>
                </div>
              }
            >
              Structured caption
            </SectionLabel>
            {editing ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck={false}
                className="h-[420px] w-full resize-none rounded-[3px] border border-input bg-background p-2 font-mono text-[11px] leading-[1.45] outline-none focus:border-[var(--lime)]/60"
              />
            ) : (
              <pre className="max-h-[520px] overflow-auto rounded-[3px] border border-border bg-background p-2 font-mono text-[11px] leading-[1.45] whitespace-pre-wrap text-foreground/85">{text}</pre>
            )}
          </div>
          {editing && (
            <button onClick={rerun} className="flex h-8 w-full items-center justify-center gap-2 rounded-[3px] border border-[var(--lime)]/50 text-[12px] font-medium text-[var(--lime)] hover:bg-[var(--lime)]/10">
              <RefreshCw className="size-3.5" /> Regenerate with this caption
            </button>
          )}
          <p className="text-[11px] leading-snug text-muted-foreground">
            The world model receives only the clean frame and this caption. Coaching marks are read by the vision model and never drawn into the generated footage. Output is a hypothetical illustration, not a prediction.
          </p>
        </div>
      )}
    </aside>
  );
}
