"use client";

import { useState } from "react";
import { Copy, Eye, Play, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { retryScenario, simulateOutcome } from "@/lib/generate";
import { cn } from "@/lib/utils";
import type { Outcome, PromptPackage, Scenario } from "@/lib/types";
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
        <span className="text-[12px] font-semibold">Analysis</span>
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
              {p.source === "vision" ? `Analysis by ${p.model}` : "No vision model"} · FastPAN2 mode: {p.prompt_mode === "rewrite" ? "rewrite (FastPAN2 wrote the caption)" : "raw (caption used verbatim)"}
            </p>
          </div>
          {(p.match_context?.minute || p.match_context?.score) && (
            <div className="space-y-1">
              <SectionLabel>Match moment</SectionLabel>
              <div className="flex items-center gap-1.5 font-mono text-[11px] whitespace-nowrap">
                {p.match_context.minute && <span className="shrink-0 rounded-[2px] bg-accent px-1.5 py-0.5">{p.match_context.minute}</span>}
                {p.match_context.score && <span className="shrink-0 rounded-[2px] bg-accent px-1.5 py-0.5">{p.match_context.score}</span>}
              </div>
              <p className="text-[12px] leading-snug text-muted-foreground">{p.match_context.note}</p>
            </div>
          )}
          {p.awareness && <AwarenessCard a={p.awareness} />}
          {p.outcomes && p.outcomes.length > 0 && <Outcomes s={s} outcomes={p.outcomes} simulated={p.simulated_outcome} />}
          {p.analysis && (
            <div className="space-y-1.5">
              <SectionLabel>Scene read</SectionLabel>
              <p className="text-[12px] text-muted-foreground">{p.analysis.camera}</p>
              <div className="space-y-0.5 font-mono text-[11px]">
                {p.analysis.players.map((pl) => (
                  <div key={pl.label} className="flex justify-between gap-2">
                    <span className={pl.has_ball ? "text-[var(--lime)]" : ""}>
                      {pl.label}
                      {pl.has_ball ? " ●" : ""}
                    </span>
                    <span className="truncate text-muted-foreground">{pl.team}</span>
                  </div>
                ))}
              </div>
              <p className="pt-1 font-mono text-[11px] text-muted-foreground">
                Ball path: {p.analysis.ball_path.map((b) => `${b.t}s ${b.height}`).join(" → ")}
              </p>
            </div>
          )}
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
            FastPAN2 receives only the clean frame and this caption. Coaching marks are read by the vision model and never drawn into the footage. The clip is one plausible illustration of the alternative, not a prediction.
          </p>
        </div>
      )}
    </aside>
  );
}

const SEE_LABEL = { yes: "Could see it", partly: "Partly in view", no: "Could not see it", unclear: "Unclear" } as const;

function AwarenessCard({ a }: { a: NonNullable<PromptPackage["awareness"]> }) {
  const tone = a.could_see_option === "yes" ? "text-[var(--lime)]" : a.could_see_option === "no" ? "text-[var(--opp)]" : "text-[var(--pass)]";
  return (
    <div className="space-y-1 rounded-[3px] border border-border bg-background/40 p-2.5">
      <div className="flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap">
        <Eye className={cn("size-3.5 shrink-0", tone)} />
        <span className={tone}>{SEE_LABEL[a.could_see_option]}</span>
        <span className="text-muted-foreground">· vision check</span>
      </div>
      <p className="text-[11.5px] leading-snug text-muted-foreground/80">{a.facing}</p>
      <p className="text-[12px] leading-snug text-muted-foreground">{a.note}</p>
    </div>
  );
}

/** Possible results of the coach's alternative, with the model's likelihood estimate and a long-shot threshold. */
function Outcomes({ s, outcomes, simulated }: { s: Scenario; outcomes: Outcome[]; simulated?: string }) {
  const [threshold, setThreshold] = useState(20);
  const sorted = [...outcomes].sort((a, b) => b.likelihood - a.likelihood);
  const total = outcomes.reduce((n, o) => n + o.likelihood, 0) || 1;
  const run = (o: Outcome) => {
    try {
      simulateOutcome(s.id, o);
      toast(`Simulating "${o.label}"`, { description: "It appears as a new scenario tab when ready." });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start");
    }
  };
  return (
    <div className="space-y-2">
      <SectionLabel right={<span className="font-mono text-[10.5px] text-muted-foreground">AI estimate, not a statistic</span>}>Possible outcomes</SectionLabel>
      <div className="space-y-1.5">
        {sorted.map((o) => {
          const pct = Math.round((o.likelihood / total) * 100);
          const longShot = pct < threshold;
          const isThis = o.id === simulated;
          const color = o.kind === "success" ? "var(--lime)" : o.kind === "partial" ? "var(--pass)" : "var(--opp)";
          return (
            <div key={o.id} className={cn("rounded-[3px] border p-2 transition-opacity", isThis ? "border-white/25 bg-accent/60" : "border-border bg-background/40", longShot && !isThis && "opacity-55")}>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{o.label}</span>
                {longShot && <span className="rounded-[2px] border border-border px-1 text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">long shot</span>}
                <span className="font-mono text-[12px]" style={{ color }}>{pct}%</span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
              </div>
              <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">{o.description}</p>
              {o.reasons.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-muted-foreground/80">
                  {o.reasons.map((r) => (
                    <li key={r}>· {r}</li>
                  ))}
                </ul>
              )}
              <div className="mt-1.5">
                {isThis ? (
                  <span className="text-[11px] text-foreground/80">Shown in this clip</span>
                ) : (
                  <button onClick={() => run(o)} className="flex items-center gap-1 text-[11px] font-medium text-[var(--lime)] hover:underline">
                    <Play className="size-3" /> Simulate this outcome
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
        Long-shot threshold
        <input type="range" min={0} max={50} step={5} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="flex-1 accent-[var(--lime)]" />
        <span className="w-8 text-right font-mono">{threshold}%</span>
      </label>
    </div>
  );
}
