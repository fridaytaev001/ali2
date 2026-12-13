import type { Annotation, Point } from "./types";

/** Visual language, shared by the live Konva overlay and the exported annotated frame. */
export const STYLE = {
  player: { stroke: "#c6f432", fill: "rgba(198,244,50,0.12)" },
  move: { stroke: "#c6f432" },
  pass: { stroke: "#ffd23f", dash: [14, 10] },
  opponent: { stroke: "#ff5a52", fill: "rgba(255,90,82,0.10)" },
  zone: { stroke: "rgba(90,180,255,0.9)", fill: "rgba(90,180,255,0.18)" },
  freehand: { stroke: "#ffffff" },
} as const;

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Drop points closer than `min` (normalized) so arrows stay smooth. */
export function simplify(points: Point[], min = 0.008): Point[] {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (const p of points.slice(1, -1)) if (dist(p, out[out.length - 1]) > min) out.push(p);
  out.push(points[points.length - 1]);
  return out;
}

/** Draws annotations with Canvas 2D at the given pixel size. Used for the annotated frame sent to the vision model. */
export function drawAnnotations2D(ctx: CanvasRenderingContext2D, list: Annotation[], w: number, h: number) {
  const scale = Math.max(w, h) / 1280;
  const lw = 4 * scale;
  const px = (p: Point) => [p.x * w, p.y * h] as const;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const a of list) {
    ctx.setLineDash([]);
    ctx.lineWidth = lw;
    if (a.kind === "player" || a.kind === "opponent") {
      const s = STYLE[a.kind];
      const [cx, cy] = px(a.points[0]);
      const r = Math.hypot((a.points[1].x - a.points[0].x) * w, (a.points[1].y - a.points[0].y) * h);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fillStyle = s.fill;
      ctx.fill();
      ctx.strokeStyle = s.stroke;
      ctx.stroke();
    } else if (a.kind === "zone") {
      const [x0, y0] = px(a.points[0]);
      const [x1, y1] = px(a.points[1]);
      ctx.fillStyle = STYLE.zone.fill;
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeStyle = STYLE.zone.stroke;
      ctx.lineWidth = lw * 0.6;
      ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    } else {
      const s = STYLE[a.kind];
      ctx.strokeStyle = s.stroke;
      if (a.kind === "pass") ctx.setLineDash(STYLE.pass.dash.map((d) => d * scale));
      ctx.beginPath();
      a.points.forEach((p, i) => (i ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
      ctx.stroke();
      if (a.kind !== "freehand" && a.points.length > 1) {
        ctx.setLineDash([]);
        const [ex, ey] = px(a.points[a.points.length - 1]);
        const back = a.points[Math.max(0, a.points.length - 4)];
        const [bx, by] = px(back);
        const ang = Math.atan2(ey - by, ex - bx);
        const hl = 18 * scale;
        ctx.fillStyle = s.stroke;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - hl * Math.cos(ang - 0.45), ey - hl * Math.sin(ang - 0.45));
        ctx.lineTo(ex - hl * Math.cos(ang + 0.45), ey - hl * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
