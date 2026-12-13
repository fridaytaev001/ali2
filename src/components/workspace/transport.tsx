"use client";

import { ChevronLeft, ChevronRight, Maximize, Pause, Play, SkipBack } from "lucide-react";
import { seek, stepFrames, togglePlay, useStore, videoRef } from "@/lib/store";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { IconButton } from "./primitives";

export const RATES = [0.25, 0.5, 1, 1.5];

export function RateSwitch({ rate, onChange }: { rate: number; onChange: (r: number) => void }) {
  return (
    <div className="flex h-7 items-center rounded-[3px] border border-border p-0.5">
      {RATES.map((r) => (
        <button
          key={r}
          onClick={() => onChange(r)}
          className={cn(
            "h-full rounded-[2px] px-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground",
            rate === r && "bg-accent text-foreground",
          )}
        >
          {r}x
        </button>
      ))}
    </div>
  );
}

export function Transport({ stageId }: { stageId: string }) {
  const playing = useStore((s) => s.playing);
  const t = useStore((s) => s.currentTime);
  const d = useStore((s) => s.duration);
  const fps = useStore((s) => s.fps);
  const rate = useStore((s) => s.rate);
  const set = useStore((s) => s.set);
  const ready = useStore((s) => !!s.videoUrl);

  const setRate = (r: number) => {
    set({ rate: r });
    if (videoRef.current) videoRef.current.playbackRate = r;
  };

  return (
    <div className="flex h-11 shrink-0 items-center gap-1 border-t border-border bg-[var(--panel)] px-2">
      <IconButton label="Back to start" side="top" disabled={!ready} onClick={() => seek(0)}>
        <SkipBack className="size-4" />
      </IconButton>
      <IconButton label="Previous frame" shortcut="←" side="top" disabled={!ready} onClick={() => stepFrames(-1)}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <button
        onClick={togglePlay}
        disabled={!ready}
        aria-label={playing ? "Pause" : "Play"}
        className="grid size-8 place-items-center rounded-[3px] bg-foreground text-background transition-transform hover:bg-white active:scale-95 disabled:opacity-35"
      >
        {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
      </button>
      <IconButton label="Next frame" shortcut="→" side="top" disabled={!ready} onClick={() => stepFrames(1)}>
        <ChevronRight className="size-4" />
      </IconButton>
      <div className="ml-2 font-mono text-[12px] tabular text-foreground">
        {formatTime(t, fps)}
        <span className="text-muted-foreground"> / {formatTime(d, fps)}</span>
      </div>
      <div className="ml-2 font-mono text-[11px] text-muted-foreground">
        F {Math.round(t * fps)} · {fps}fps
      </div>
      <div className="flex-1" />
      <RateSwitch rate={rate} onChange={setRate} />
      <IconButton
        label="Fullscreen"
        side="top"
        disabled={!ready}
        onClick={() => {
          const el = document.getElementById(stageId);
          if (document.fullscreenElement) void document.exitFullscreen();
          else void el?.requestFullscreen();
        }}
      >
        <Maximize className="size-4" />
      </IconButton>
    </div>
  );
}
