export function formatTime(t: number, fps?: number) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const base = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (fps) return `${base}:${String(Math.floor((t % 1) * fps)).padStart(2, "0")}`;
  return `${base}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
}
