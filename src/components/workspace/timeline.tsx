"use client";

import { useEffect, useRef, useState } from "react";
import { GitBranch, Loader2, AlertTriangle } from "lucide-react";
import { seek, useStore, videoRef } from "@/lib/store";
import { makeThumbnails } from "@/lib/frame";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const LANE_H = 18;

export function Timeline() {
  const url = useStore((s) => s.videoUrl);
  const d = useStore((s) => s.duration);
  const t = useStore((s) => s.currentTime);
  const playing = useStore((s) => s.playing);
  const scenarios = useStore((s) => s.scenarios);
  const hasAnn = useStore((s) => s.annotations.length > 0);
  const openCompare = useStore((s) => s.openCompare);
  const activeId = useStore((s) => s.activeScenarioId);
  const [thumbState, setThumbState] = useState<{ url: string | null; thumbs: string[] }>({ url: null, thumbs: [] });
  const thumbs = thumbState.url === url ? thumbState.thumbs : [];
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    makeThumbnails(url, 16)
      .then((th) => alive && setThumbState({ url, thumbs: th }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [url]);

  const pct = (x: number) => (d ? `${(Math.min(x, d) / d) * 100}%` : "0%");
  const timeAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * d;
  };
  const onDown = (e: React.PointerEvent) => {
    if (!d) return;
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    videoRef.current?.pause();
    seek(timeAt(e.clientX));
  };
  const onMove = (e: React.PointerEvent) => dragging.current && seek(timeAt(e.clientX));
  const onUp = () => (dragging.current = false);

  const ticks = d ? Array.from({ length: Math.floor(d) + 1 }, (_, i) => i) : [];
  const step = d > 60 ? 10 : d > 20 ? 5 : 1;

  return (
    <div className="shrink-0 border-t border-border bg-[var(--panel)] px-3 pt-1.5 pb-2 select-none">
      <div className="relative ml-[92px]">
        {/* ruler */}
        <div className="relative h-4">
          {ticks.map((i) => (
            <div key={i} className="absolute top-0 h-full" style={{ left: pct(i) }}>
              <div className={cn("w-px bg-border", i % step === 0 ? "h-2" : "h-1")} />
              {i % step === 0 && <span className="absolute top-1.5 left-1 font-mono text-[9px] text-muted-foreground">{formatTime(i).slice(0, 5)}</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-stretch gap-2">
        <div className="flex w-[84px] shrink-0 items-center text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Original</div>
        <div
          ref={track}
          className="relative h-12 flex-1 cursor-ew-resize overflow-hidden rounded-[3px] bg-black hairline"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          <div className="flex h-full w-full opacity-80">
            {thumbs.length
              ? thumbs.map((src, i) => // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt="" draggable={false} className="h-full min-w-0 flex-1 object-cover" />)
              : url && <div className="h-full w-full animate-pulse bg-muted" />}
          </div>
          {scenarios.map((s) => (
            <div key={s.id} className="pointer-events-none absolute top-0 h-full w-px" style={{ left: pct(s.decisionTime), background: s.color }}>
              <div className="absolute -top-px -left-[3px] size-[7px] rotate-45" style={{ background: s.color }} />
            </div>
          ))}
          {/* playhead */}
          <div className="pointer-events-none absolute top-0 h-full" style={{ left: pct(t) }}>
            <div className={cn("absolute top-0 -left-px h-full w-0.5", !playing && hasAnn ? "bg-[var(--lime)]" : "bg-white")} />
            <div className={cn("absolute -top-px -left-[5px] h-2 w-3 rounded-b-[2px]", !playing && hasAnn ? "bg-[var(--lime)]" : "bg-white")} />
          </div>
        </div>
      </div>

      {!playing && hasAnn && d > 0 && (
        <div className="relative mt-1 ml-[92px] h-4">
          <div className="absolute flex -translate-x-1/2 items-center gap-1 rounded-[2px] bg-[var(--lime)] px-1.5 font-mono text-[9px] leading-4 font-bold text-black" style={{ left: pct(t) }}>
            SIMULATION START {formatTime(t)}
          </div>
        </div>
      )}

      {scenarios.length > 0 && (
        <div className="mt-1 space-y-[3px]">
          {scenarios.map((s) => (
            <div key={s.id} className="flex items-center gap-2" style={{ height: LANE_H }}>
              <div className="flex w-[84px] shrink-0 items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                <GitBranch className="size-3 shrink-0" style={{ color: s.color }} />
                <span className="truncate">{s.name}</span>
              </div>
              <div className="relative h-full flex-1 overflow-hidden">
                <button
                  onClick={() => s.status === "succeeded" && openCompare(s.id)}
                  className={cn(
                    "absolute top-0 flex h-full items-center gap-1 overflow-hidden rounded-[2px] border-l-2 px-1.5 text-[10px] font-medium whitespace-nowrap transition-[filter]",
                    s.status === "succeeded" ? "cursor-pointer hover:brightness-125" : "cursor-default",
                    activeId === s.id && "ring-1 ring-white/60",
                  )}
                  style={{
                    left: pct(s.decisionTime),
                    width: d ? `max(64px, ${(Math.min(s.durationSec, d - s.decisionTime) / d) * 100}%)` : 64,
                    borderColor: s.color,
                    background: `color-mix(in oklch, ${s.color} 22%, transparent)`,
                    color: s.color,
                  }}
                >
                  {s.status === "failed" ? <AlertTriangle className="size-3" /> : s.status !== "succeeded" ? <Loader2 className="size-3 animate-spin" /> : null}
                  {s.status === "succeeded" ? `${s.durationSec}s ${s.provider === "demo" ? "demo" : "sim"}${s.decisionTime + s.durationSec > d ? " →" : ""}` : s.status}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
