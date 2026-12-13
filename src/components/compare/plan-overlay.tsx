"use client";

import type { SceneAnalysis } from "@/lib/types";

/**
 * The vision model's plan drawn over the original footage: planned ball path (white, dashed,
 * thicker when lofted) and key player runs (thin). Normalized coordinates, SVG scaled to the frame.
 */
export function PlanOverlay({ plan, clock }: { plan: SceneAnalysis; clock: number }) {
  const pts = (p: { x: number; y: number }[]) => p.map((q) => `${q.x},${q.y}`).join(" ");
  const ball = interp(plan.ball_path, Math.max(0, clock));
  return (
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
      {plan.player_moves.map((m) => (
        <g key={m.label}>
          <polyline points={pts(m.path)} fill="none" stroke="#5ab4ff" strokeWidth={2} strokeOpacity={0.85} vectorEffect="non-scaling-stroke" />
          {m.path.length > 0 && <circle cx={m.path[0].x} cy={m.path[0].y} r={0.006} fill="#5ab4ff" />}
        </g>
      ))}
      <polyline points={pts(plan.ball_path)} fill="none" stroke="white" strokeWidth={3} strokeDasharray="7 6" vectorEffect="non-scaling-stroke" />
      {plan.ball_path.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.height === "lofted" ? 0.008 : 0.005} fill={p.height === "lofted" ? "#ffd23f" : "white"} />
      ))}
      {ball && clock >= 0 && <circle cx={ball.x} cy={ball.y} r={0.011} fill="none" stroke="#c6f432" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

function interp(path: SceneAnalysis["ball_path"], t: number) {
  if (!path.length) return null;
  if (t <= path[0].t) return path[0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (t <= b.t) {
      const u = (t - a.t) / Math.max(b.t - a.t, 1e-6);
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
  return path[path.length - 1];
}
