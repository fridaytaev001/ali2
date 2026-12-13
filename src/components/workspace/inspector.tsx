"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, GitBranch, Loader2, RotateCcw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { generateScenario, retryScenario } from "@/lib/generate";
import { formatTime } from "@/lib/format";
import { ACTION_LABELS, type ActionType, type Scenario } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SectionLabel } from "./primitives";

const DURATIONS = [5, 10, 15, 20];

const PRESETS: { label: string; action: ActionType; text: string }[] = [
  { label: "Pass to the free man", action: "pass", text: "Instead of dribbling into the two defenders, play a firm ground pass to the unmarked teammate shown by the arrow. He takes a touch and turns to face goal." },
  { label: "Through ball", action: "through_ball", text: "Play the through ball into the space behind the defensive line for the forward making the run. The forward races onto it; the nearest centre back turns and chases." },
  { label: "Switch play", action: "switch_play", text: "Switch the play with a lofted diagonal pass to the far winger, who is in space. The defence has to shift across." },
  { label: "Shoot early", action: "shot", text: "Take the shot first time from here instead of taking an extra touch. The goalkeeper reacts." },
];

export function Inspector() {
  const draft = useStore((s) => s.draft);
  const setDraft = useStore((s) => s.setDraft);
  const annotations = useStore((s) => s.annotations);
  const scenarios = useStore((s) => s.scenarios);
  const t = useStore((s) => s.currentTime);
  const playing = useStore((s) => s.playing);
  const hasVideo = useStore((s) => !!s.videoUrl);
  const config = useStore((s) => s.config);
  const [busy, setBusy] = useState(false);

  const player = annotations.find((a) => a.kind === "player");
  const arrows = annotations.filter((a) => a.kind === "move" || a.kind === "pass").length;
  const canGenerate = hasVideo && !busy && (annotations.length > 0 || draft.instructions.trim().length > 0);

  const onGenerate = async () => {
    setBusy(true);
    try {
      await generateScenario();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not capture the frame");
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-l border-border bg-[var(--panel)]">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <section className="space-y-2">
          <SectionLabel right={<span className="font-mono text-[11px] text-[var(--lime)]">{playing ? "playing" : `@ ${formatTime(t)}`}</span>}>Decision point</SectionLabel>
          <div className={cn("flex items-center gap-3 rounded-[3px] border p-2.5", player ? "border-[var(--lime)]/40 bg-[var(--lime)]/[0.06]" : "border-dashed border-border")}>
            <div className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2", player ? "border-[var(--lime)]" : "border-border")}>
              <span className={cn("size-2 rounded-full", player ? "bg-[var(--lime)]" : "bg-muted")} />
            </div>
            <div className="min-w-0 text-[12px] leading-tight">
              <div className="font-medium">{player ? "Player selected" : "No player selected"}</div>
              <div className="truncate text-muted-foreground">
                {player ? `at ${(player.points[0].x * 100).toFixed(0)}%, ${(player.points[0].y * 100).toFixed(0)}% · ${arrows} arrow${arrows === 1 ? "" : "s"}` : "Pause, press V and click a player"}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <SectionLabel>Scenario</SectionLabel>
          <input
            value={draft.name}
            onChange={(e) => setDraft({ name: e.target.value })}
            className="h-8 w-full rounded-[3px] border border-input bg-background px-2.5 text-[13px] outline-none focus:border-[var(--lime)]/60"
            placeholder="Scenario name"
          />
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <select
              value={draft.actionType}
              onChange={(e) => setDraft({ actionType: e.target.value as ActionType })}
              className="h-8 w-full appearance-none rounded-[3px] border border-input bg-background bg-[length:12px] bg-[right_8px_center] bg-no-repeat px-2.5 text-[13px] outline-none focus:border-[var(--lime)]/60"
              style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a8f98' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
            >
              {Object.entries(ACTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <div className="flex h-8 items-center rounded-[3px] border border-input p-0.5">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDraft({ durationSec: d })}
                  className={cn("h-full rounded-[2px] px-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground", draft.durationSec === d && "bg-accent text-foreground")}
                >
                  {d}s
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <SectionLabel>Your read as coach</SectionLabel>
          <textarea
            value={draft.instructions}
            onChange={(e) => setDraft({ instructions: e.target.value })}
            rows={4}
            placeholder="Your read of the game, as a coach. What should he have done, and why? e.g. He never checked his shoulder; the left back was free. Switch it early and the winger is one-on-one."
            className="w-full resize-none rounded-[3px] border border-input bg-background px-2.5 py-2 text-[13px] leading-snug outline-none placeholder:text-muted-foreground/70 focus:border-[var(--lime)]/60"
          />
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => setDraft({ actionType: p.action, instructions: p.text, name: draft.name })}
                className="rounded-[3px] border border-border px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-[var(--lime)]/50 hover:text-foreground"
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>

        <button
          onClick={onGenerate}
          disabled={!canGenerate}
          className="group flex h-10 w-full items-center justify-center gap-2 rounded-[3px] bg-[var(--lime)] text-[13px] font-semibold text-black transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-30"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          Generate alternative
        </button>
        <p className="-mt-3 text-[11px] leading-snug text-muted-foreground">
          {config?.provider === "demo"
            ? "Demo mode: returns prerecorded placeholder clips, not AI output."
            : config?.visionReady
              ? `${config.visionModel} reads the play, estimates the possible outcomes, and writes the FastPAN2 caption for your plan working. Only the clean frame reaches FastPAN2.`
              : "No vision model: FastPAN2 rewrites your instructions itself. Only the clean frame reaches FastPAN2."}
        </p>

        <section className="space-y-2">
          <SectionLabel right={<span className="font-mono text-[11px] text-muted-foreground">{scenarios.length}</span>}>Scenarios</SectionLabel>
          {scenarios.length === 0 ? (
            <div className="rounded-[3px] border border-dashed border-border p-3 text-[12px] leading-snug text-muted-foreground">
              Each generation is saved here as a branch from its decision point. Switch between them without regenerating.
            </div>
          ) : (
            <div className="space-y-1">
              {[...scenarios].reverse().map((s) => (
                <ScenarioRow key={s.id} s={s} />
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}

function ScenarioRow({ s }: { s: Scenario }) {
  const openCompare = useStore((st) => st.openCompare);
  const branchFrom = useStore((st) => st.branchFrom);
  const remove = useStore((st) => st.removeScenario);
  const active = useStore((st) => st.activeScenarioId === s.id && st.mode === "compare");
  const done = s.status === "succeeded";

  return (
    <div className={cn("group rounded-[3px] border border-transparent bg-background/40 p-2 transition-colors hover:border-border", active && "border-border bg-accent/50")}>
      <button className="flex w-full items-start gap-2 text-left" onClick={() => done && openCompare(s.id)} disabled={!done}>
        <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: s.color }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-medium">{s.name}</span>
            {done && s.provider === "demo" && <span className="rounded-[2px] bg-[var(--pass)]/15 px-1 text-[9px] font-bold tracking-wide text-[var(--pass)]">DEMO</span>}
          </div>
          <div className="font-mono text-[10.5px] text-muted-foreground">
            {formatTime(s.decisionTime)} · {ACTION_LABELS[s.actionType]} · {s.durationSec}s
          </div>
          <StatusLine s={s} />
        </div>
      </button>
      <div className={cn("mt-1.5 items-center gap-1 pl-4 group-hover:flex", s.status === "failed" ? "flex" : "hidden")}>
        {s.status === "failed" && (
          <RowAction onClick={() => void retryScenario(s.id)} icon={<RotateCcw className="size-3" />}>
            Retry
          </RowAction>
        )}
        <RowAction onClick={() => branchFrom(s.id)} icon={<GitBranch className="size-3" />}>
          New branch here
        </RowAction>
        <div className="flex-1" />
        <RowAction onClick={() => remove(s.id)} icon={<Trash2 className="size-3" />} />
      </div>
    </div>
  );
}

function RowAction({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-6 items-center gap-1 rounded-[2px] px-1.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground">
      {icon}
      {children}
    </button>
  );
}

function StatusLine({ s }: { s: Scenario }) {
  if (s.status === "succeeded")
    return (
      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--lime)]">
        <CheckCircle2 className="size-3" /> Ready to compare
      </div>
    );
  if (s.status === "failed")
    return (
      <div className="mt-0.5 flex items-start gap-1 text-[11px] leading-snug text-[var(--opp)]">
        <AlertTriangle className="mt-px size-3 shrink-0" />
        <span className="line-clamp-3">{s.error || "Generation failed"}</span>
      </div>
    );
  const Icon = s.status === "queued" ? CircleDashed : s.status === "analyzing" ? Sparkles : Loader2;
  return (
    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
      <Icon className={cn("size-3", s.status !== "queued" && "animate-spin [animation-duration:1.6s]")} />
      <span className="truncate">{s.stage || s.status}</span>
    </div>
  );
}
