"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { useStore, videoRef } from "@/lib/store";
import { useContainRect } from "@/hooks/use-contain-rect";
import { formatTime } from "@/lib/format";

const AnnotationLayer = dynamic(() => import("./annotation-layer"), { ssr: false });

export function VideoStage() {
  const url = useStore((s) => s.videoUrl);
  const size = useStore((s) => s.videoSize);
  const playing = useStore((s) => s.playing);
  const annotations = useStore((s) => s.annotations);
  const currentTime = useStore((s) => s.currentTime);
  const pending = useStore((s) => s.scenarios.findLast((x) => x.status === "queued" || x.status === "analyzing" || x.status === "generating"));
  const wrap = useRef<HTMLDivElement>(null);
  const local = useRef<HTMLVideoElement>(null);
  const rect = useContainRect(wrap, size.w / size.h);

  useEffect(() => {
    const v = local.current;
    if (!v) return;
    videoRef.current = v;
    const set = useStore.getState().set;
    let raf = 0;
    const tick = () => {
      set({ currentTime: v.currentTime });
      if (!v.paused) raf = requestAnimationFrame(tick);
    };
    const onMeta = () => {
      const st = useStore.getState();
      set({ duration: v.duration, videoSize: { w: v.videoWidth || 16, h: v.videoHeight || 9 } });
      // Restore the playhead after a remount (e.g. returning from compare to branch).
      if (st.currentTime > 0) v.currentTime = Math.min(st.currentTime, v.duration);
      else if (!fpsKnown.has(v.src)) estimateFps(v);
    };
    const onPlay = () => {
      set({ playing: true });
      raf = requestAnimationFrame(tick);
    };
    const onPause = () => {
      cancelAnimationFrame(raf);
      set({ playing: false, currentTime: v.currentTime });
    };
    const onSeeked = () => set({ currentTime: v.currentTime });
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("seeked", onSeeked);
    v.addEventListener("ended", onPause);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("seeked", onSeeked);
      v.removeEventListener("ended", onPause);
      if (videoRef.current === v) videoRef.current = null;
    };
  }, [url]);

  return (
    <div ref={wrap} className="relative min-h-0 flex-1 overflow-hidden bg-black">
      {url && (
        <div className="absolute" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
          <video ref={local} src={url} className="absolute inset-0 h-full w-full" playsInline preload="auto" muted />
          {rect.w > 0 && <AnnotationLayer width={rect.w} height={rect.h} />}
          {!playing && annotations.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-sm bg-black/70 px-2 py-1 font-mono text-[11px] text-[var(--lime)] backdrop-blur">
              <span className="size-1.5 rounded-full bg-[var(--lime)]" />
              DECISION POINT {formatTime(currentTime)}
            </div>
          )}
          {pending && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute inset-x-0 h-24 animate-[scan_2.4s_ease-in-out_infinite] bg-gradient-to-b from-transparent via-[var(--lime)]/10 to-transparent" />
              <div className="absolute top-3 right-3 w-[260px] rounded-[3px] border border-[var(--lime)]/30 bg-black/80 p-3 backdrop-blur">
                <div className="flex items-center gap-2 text-[12px] font-semibold">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--lime)] opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-[var(--lime)]" />
                  </span>
                  Simulating {pending.name}
                </div>
                <div className="mt-2 space-y-1 font-mono text-[10.5px]">
                  {(["analyzing", "generating"] as const).map((st, i) => {
                    const order = ["queued", "analyzing", "generating"].indexOf(pending.status);
                    const done = order > i + 1;
                    const now = order === i + 1;
                    return (
                      <div key={st} className={done ? "text-[var(--lime)]" : now ? "text-foreground" : "text-muted-foreground/60"}>
                        {done ? "✓" : now ? "›" : "·"} {st === "analyzing" ? "Read the play, write PAN 2 caption" : "Render continuation from clean frame"}
                      </div>
                    );
                  })}
                  <div className="truncate pt-1 text-muted-foreground">{pending.stage || "Queued"}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const fpsKnown = new Set<string>();

/** Estimate frame rate from requestVideoFrameCallback; falls back to 30 (24 for the demo clip). */
function estimateFps(v: HTMLVideoElement) {
  fpsKnown.add(v.src);
  const st = useStore.getState();
  if (st.isDemo) return st.set({ fps: 24 });
  const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, m: { mediaTime: number }) => void) => number }).requestVideoFrameCallback;
  if (!rvfc) return st.set({ fps: 30 });
  const times: number[] = [];
  const wasMuted = v.muted;
  const startAt = v.currentTime;
  const cb = (_: number, m: { mediaTime: number }) => {
    times.push(m.mediaTime);
    if (times.length < 8) rvfc.call(v, cb);
    else {
      v.pause();
      v.currentTime = startAt;
      v.muted = wasMuted;
      const deltas = times.slice(1).map((t, i) => t - times[i]).filter((d) => d > 0);
      const d = deltas.sort()[Math.floor(deltas.length / 2)] || 1 / 30;
      const fps = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].reduce((a, b) => (Math.abs(1 / d - b) < Math.abs(1 / d - a) ? b : a));
      useStore.getState().set({ fps });
    }
  };
  rvfc.call(v, cb);
  v.muted = true;
  void v.play().catch(() => st.set({ fps: 30 }));
}
