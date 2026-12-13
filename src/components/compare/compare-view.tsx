"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, FileJson, Maximize, Pause, Play, RotateCcw, Split } from "lucide-react";
import { useStore } from "@/lib/store";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Scenario } from "@/lib/types";
import { IconButton } from "../workspace/primitives";
import { RateSwitch } from "../workspace/transport";
import { useContainRect } from "@/hooks/use-contain-rect";
import { PromptPanel } from "./prompt-panel";
import { PlanOverlay } from "./plan-overlay";

const AnnotationLayer = dynamic(() => import("../workspace/annotation-layer"), { ssr: false });
const FRAME = 1 / 24;

export function CompareView() {
  const sc = useStore((s) => s.scenarios.find((x) => x.id === s.activeScenarioId));
  if (!sc || !sc.videoUrl) return null;
  // Keyed so all playback state resets when the coach switches scenarios.
  return <CompareBody key={sc.id} sc={sc} />;
}

function CompareBody({ sc }: { sc: Scenario }) {
  const scenarios = useStore((s) => s.scenarios);
  const set = useStore((s) => s.set);
  const branchFrom = useStore((s) => s.branchFrom);
  const videoUrl = useStore((s) => s.videoUrl)!;
  const origDuration = useStore((s) => s.duration);
  const size = useStore((s) => s.videoSize);
  const ready = scenarios.filter((s) => s.status === "succeeded");

  const [preroll, setPreroll] = useState(2);
  const [clock, setClock] = useState(-2);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [genDur, setGenDur] = useState(sc.durationSec);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showPlan, setShowPlan] = useState(true);
  const plan = sc.prompt?.analysis;

  const left = useRef<HTMLVideoElement>(null);
  const rightOrig = useRef<HTMLVideoElement>(null);
  const gen = useRef<HTMLVideoElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const clockRef = useRef(-2);
  const setClockBoth = (v: number) => {
    clockRef.current = v;
    setClock(v);
  };

  const dec = sc.decisionTime;

  /** Put every video at the frame for clock value c. */
  const apply = useCallback(
    (c: number, isPlaying: boolean, hard = false) => {
      const tol = hard ? 0.001 : 0.12;
      const drive = (v: HTMLVideoElement | null, target: number, active: boolean, max: number) => {
        if (!v) return;
        const t = Math.max(0, Math.min(target, Math.max(0, max - 0.04)));
        if (Math.abs(v.currentTime - t) > tol) v.currentTime = t;
        v.playbackRate = rate;
        const shouldPlay = isPlaying && active && target < max;
        if (shouldPlay && v.paused) void v.play().catch(() => {});
        if (!shouldPlay && !v.paused) v.pause();
      };
      drive(left.current, dec + c, true, origDuration || Infinity);
      drive(rightOrig.current, dec + Math.min(c, 0), c < 0, origDuration || Infinity);
      drive(gen.current, Math.max(c, 0), c >= 0, gen.current?.duration || genDur);
    },
    [dec, origDuration, rate, genDur],
  );

  // Park every player on the first lead-in frame once mounted.
  useEffect(() => {
    const id = requestAnimationFrame(() => apply(-2, false, true));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Master clock.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = clockRef.current + ((now - last) / 1000) * rate;
      last = now;
      if (next >= genDur) {
        setClockBoth(genDur);
        setPlaying(false);
        apply(genDur, false, true);
        return;
      }
      setClockBoth(next);
      apply(next, true);
      raf = requestAnimationFrame(tick);
    };
    apply(clockRef.current, true, true);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, rate, genDur, apply]);

  const seekTo = (c: number) => {
    const v = Math.max(-preroll, Math.min(genDur, c));
    setClockBoth(v);
    apply(v, playing, true);
  };
  const toggle = () => {
    if (!playing && clockRef.current >= genDur - 0.01) seekTo(-preroll);
    setPlaying((p) => !p);
  };
  const step = (n: number) => {
    setPlaying(false);
    const v = Math.max(-preroll, Math.min(genDur, clockRef.current + n * FRAME));
    setClockBoth(v);
    apply(v, false, true);
  };
  const replay = () => {
    seekTo(-preroll);
    setPlaying(true);
  };

  // Keyboard: space, arrows, R.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (e.key.toLowerCase() === "r") replay();
      else if (e.key === "Escape" && !document.fullscreenElement) set({ mode: "edit" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const isDemo = sc.provider === "demo";
  const span = genDur + preroll;
  const pos = (c: number) => `${((c + preroll) / span) * 100}%`;
  const diverged = clock >= 0;
  const origEnded = dec + clock >= origDuration - 0.05;

  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col bg-background">
      {/* header */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border bg-[var(--panel)] px-3">
        <button onClick={() => set({ mode: "edit" })} className="flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-[12px] text-muted-foreground hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Workspace
        </button>
        <div className="mx-1 h-5 w-px bg-border" />
        <span className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Compare</span>
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {ready.map((s) => (
            <button
              key={s.id}
              onClick={() => set({ activeScenarioId: s.id })}
              className={cn(
                "flex h-7 shrink-0 items-center gap-1.5 rounded-[3px] border px-2.5 text-[12px] transition-colors",
                s.id === sc.id ? "border-white/25 bg-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.name}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {plan && (
          <button
            onClick={() => setShowPlan((v) => !v)}
            className={cn("flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-[12px] text-muted-foreground hover:bg-accent hover:text-foreground", showPlan && "bg-accent text-foreground")}
          >
            <span className="h-0 w-4 border-t-2 border-dashed border-white" /> AI plan
          </button>
        )}
        <button
          onClick={() => setShowPrompt((v) => !v)}
          className={cn("flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-[12px] text-muted-foreground hover:bg-accent hover:text-foreground", showPrompt && "bg-accent text-foreground")}
        >
          <FileJson className="size-3.5" /> PAN 2 prompt
        </button>
        <button onClick={() => branchFrom(sc.id)} className="flex h-7 items-center gap-1.5 rounded-[3px] border border-border px-2.5 text-[12px] font-medium hover:border-[var(--lime)]/50">
          <Split className="size-3.5 text-[var(--lime)]" /> New branch from {formatTime(sc.decisionTime)}
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* panes */}
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-px bg-border">
            <Pane
              title="Original"
              subtitle="Recorded footage"
              tone="neutral"
              ratio={size.w / size.h}
              badge={origEnded ? "Footage ends here" : null}
            >
              {(r) => (
                <>
                  <video ref={left} src={videoUrl} muted playsInline preload="auto" className="absolute inset-0 h-full w-full" />
                  <div className={cn("pointer-events-none absolute inset-0 transition-opacity duration-500", clock > -0.8 && clock < 0.6 ? "opacity-90" : "opacity-0")}>
                    {r.w > 0 && <AnnotationLayer width={r.w} height={r.h} readOnly annotations={sc.annotations} />}
                  </div>
                  {plan && showPlan && clock >= -0.8 && <PlanOverlay plan={plan} clock={clock} />}
                </>
              )}
            </Pane>
            <Pane
              title={sc.name}
              subtitle={isDemo ? "Demo placeholder · not AI output" : "Hypothetical AI simulation · FastPAN2"}
              tone={isDemo ? "demo" : "sim"}
              color={sc.color}
              ratio={1248 / 704}
              badge={!diverged ? "Shared history" : null}
            >
              {() => (
                <>
              <video ref={rightOrig} src={videoUrl} muted playsInline preload="auto" className={cn("absolute inset-0 h-full w-full object-cover", diverged && "invisible")} />
              <video
                ref={gen}
                src={sc.videoUrl}
                muted
                playsInline
                preload="auto"
                onLoadedMetadata={(e) => setGenDur(e.currentTarget.duration || sc.durationSec)}
                className={cn("absolute inset-0 h-full w-full", !diverged && "invisible")}
              />
                </>
              )}
            </Pane>
          </div>

          {/* shared scrubber */}
          <div className="shrink-0 border-t border-border bg-[var(--panel)] px-3 pt-2">
            <div
              className="relative h-7 cursor-ew-resize"
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const go = (x: number) => seekTo(((x - r.left) / r.width) * span - preroll);
                go(e.clientX);
                e.currentTarget.setPointerCapture(e.pointerId);
                e.currentTarget.onpointermove = (ev) => go(ev.clientX);
                e.currentTarget.onpointerup = (ev) => {
                  (ev.currentTarget as HTMLElement).onpointermove = null;
                };
              }}
            >
              <div className="absolute top-3 right-0 left-0 h-1 rounded-full bg-muted" />
              <div className="absolute top-3 left-0 h-1 rounded-l-full bg-white/30" style={{ width: pos(0) }} />
              <div className="absolute top-3 h-1 rounded-r-full" style={{ left: pos(0), right: 0, background: `color-mix(in oklch, ${sc.color} 45%, transparent)` }} />
              {/* divergence */}
              <div className="absolute top-0 h-7 w-px bg-[var(--lime)]" style={{ left: pos(0) }}>
                <span className="absolute -top-0.5 left-1.5 font-mono text-[9px] font-bold whitespace-nowrap text-[var(--lime)]">REALITY DIVERGES</span>
              </div>
              {/* head */}
              <div className="pointer-events-none absolute top-1.5 size-4 -translate-x-1/2 rounded-full border-2 border-background bg-white shadow" style={{ left: pos(clock) }} />
            </div>
            <div className="flex h-11 items-center gap-1">
              <IconButton label="Replay" shortcut="R" side="top" onClick={replay}>
                <RotateCcw className="size-4" />
              </IconButton>
              <IconButton label="Previous frame" shortcut="←" side="top" onClick={() => step(-1)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="grid size-8 place-items-center rounded-[3px] bg-foreground text-background hover:bg-white active:scale-95">
                {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
              </button>
              <IconButton label="Next frame" shortcut="→" side="top" onClick={() => step(1)}>
                <ChevronRight className="size-4" />
              </IconButton>
              <div className="ml-2 font-mono text-[12px] tabular">
                <span className={clock < 0 ? "text-muted-foreground" : "text-[var(--lime)]"}>
                  {clock < 0 ? "−" : "+"}
                  {formatTime(Math.abs(clock))}
                </span>
                <span className="text-muted-foreground"> from decision · orig {formatTime(dec + clock)}</span>
              </div>
              <div className="flex-1" />
              <div className="flex h-7 items-center rounded-[3px] border border-border p-0.5">
                {[0, 2, 4].map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setPreroll(p);
                      setPlaying(false);
                      setClockBoth(-p);
                      apply(-p, false, true);
                    }}
                    className={cn("h-full rounded-[2px] px-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground", preroll === p && "bg-accent text-foreground")}
                  >
                    {p ? `−${p}s lead-in` : "no lead-in"}
                  </button>
                ))}
              </div>
              <RateSwitch rate={rate} onChange={setRate} />
              <IconButton
                label="Fullscreen comparison"
                side="top"
                onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void root.current?.requestFullscreen())}
              >
                <Maximize className="size-4" />
              </IconButton>
            </div>
          </div>
        </div>
        {showPrompt && <PromptPanel s={sc} onClose={() => setShowPrompt(false)} />}
      </div>
    </div>
  );
}

function Pane({
  title,
  subtitle,
  tone,
  color,
  ratio,
  badge,
  children,
}: {
  title: string;
  subtitle: string;
  tone: "neutral" | "sim" | "demo";
  color?: string;
  ratio: number;
  badge: string | null;
  children: (rect: { w: number; h: number }) => React.ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const rect = useContainRect(wrap, ratio);
  return (
    <div className="flex min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center gap-2 px-3">
        {color && <span className="size-2 rounded-full" style={{ background: color }} />}
        <span className="text-[13px] font-semibold">{title}</span>
        <span
          className={cn(
            "rounded-[2px] px-1.5 py-px text-[10px] font-bold tracking-wide uppercase",
            tone === "neutral" && "bg-muted text-muted-foreground",
            tone === "sim" && "bg-[var(--lime)]/12 text-[var(--lime)]",
            tone === "demo" && "bg-[var(--pass)]/15 text-[var(--pass)]",
          )}
        >
          {subtitle}
        </span>
      </div>
      <div ref={wrap} className="relative min-h-0 flex-1 bg-black">
        <div className="absolute overflow-hidden" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
          {children(rect)}
        </div>
        {badge && <div className="absolute top-2 right-2 rounded-[2px] bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white/80">{badge}</div>}
      </div>
    </div>
  );
}
