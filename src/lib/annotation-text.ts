import type { Annotation } from "./types";

const f = (n: number) => n.toFixed(3);

const NAMES: Record<Annotation["kind"], string> = {
  player: "Selected player (green circle)",
  move: "Movement path (solid green arrow)",
  pass: "Pass (dashed yellow arrow)",
  opponent: "Opponent highlight (red circle)",
  zone: "Tactical zone (shaded box)",
  freehand: "Freehand mark",
};

/** Plain-text geometry for the vision model and the template fallback. */
export function describeAnnotations(list: Annotation[]): string {
  if (!list.length) return "(no annotations)";
  return list
    .map((a, i) => {
      const p = a.points;
      let geo = "";
      if (a.kind === "player" || a.kind === "opponent") {
        const r = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
        geo = `center (${f(p[0].x)}, ${f(p[0].y)}), radius ${f(r)}`;
      } else if (a.kind === "zone") {
        geo = `from (${f(p[0].x)}, ${f(p[0].y)}) to (${f(p[1].x)}, ${f(p[1].y)})`;
      } else {
        const s = p[0];
        const e = p[p.length - 1];
        geo = `from (${f(s.x)}, ${f(s.y)}) to (${f(e.x)}, ${f(e.y)}), ${p.length} points`;
      }
      return `${i + 1}. ${NAMES[a.kind]}: ${geo}`;
    })
    .join("\n");
}

/** Rough screen-region words for a normalized point, used by the template prompt. */
export function regionOf(p: { x: number; y: number }): string {
  const h = p.x < 0.33 ? "left" : p.x > 0.66 ? "right" : "center";
  const v = p.y < 0.33 ? "far" : p.y > 0.66 ? "near" : "middle";
  return `${v} ${h}`;
}
