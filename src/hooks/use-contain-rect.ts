"use client";

import { useEffect, useState, type RefObject } from "react";

/** The rectangle an object-fit: contain child of aspect `ratio` occupies inside `ref`. */
export function useContainRect(ref: RefObject<HTMLElement | null>, ratio: number) {
  const [rect, setRect] = useState({ x: 0, y: 0, w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      let w = W;
      let h = W / ratio;
      if (h > H) {
        h = H;
        w = H * ratio;
      }
      setRect({ x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w: Math.round(w), h: Math.round(h) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, ratio]);
  return rect;
}
