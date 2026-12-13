"use client";

import { useRef, useState } from "react";
import { Arrow, Ellipse, Group, Layer, Line, Rect, Stage, Tag, Text, Label } from "react-konva";
import type Konva from "konva";
import { useStore, videoRef } from "@/lib/store";
import { STYLE, simplify } from "@/lib/draw";
import type { Annotation, AnnotationKind, Point, ToolId } from "@/lib/types";

const TOOL_KIND: Partial<Record<ToolId, AnnotationKind>> = {
  select: "player",
  move: "move",
  pass: "pass",
  circle: "opponent",
  zone: "zone",
  freehand: "freehand",
};

export default function AnnotationLayer({ width, height, readOnly = false, annotations: forced }: { width: number; height: number; readOnly?: boolean; annotations?: Annotation[] }) {
  const tool = useStore((s) => s.tool);
  const stored = useStore((s) => s.annotations);
  const commit = useStore((s) => s.commit);
  const annotations = forced ?? stored;
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const drawing = useRef(false);

  const norm = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>): Point | null => {
    const p = e.target.getStage()?.getPointerPosition();
    if (!p) return null;
    return { x: Math.min(1, Math.max(0, p.x / width)), y: Math.min(1, Math.max(0, p.y / height)) };
  };

  const onDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (readOnly || tool === "eraser") return;
    const kind = TOOL_KIND[tool];
    const p = norm(e);
    if (!kind || !p) return;
    const v = videoRef.current;
    if (v && !v.paused) v.pause();
    drawing.current = true;
    setDraft({ id: crypto.randomUUID(), kind, points: [p, p] });
  };

  const onMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!drawing.current || !draft) return;
    const p = norm(e);
    if (!p) return;
    if (draft.kind === "move" || draft.kind === "freehand") {
      setDraft({ ...draft, points: [...draft.points, p] });
    } else {
      setDraft({ ...draft, points: [draft.points[0], p] });
    }
  };

  const onUp = () => {
    if (!drawing.current || !draft) return;
    drawing.current = false;
    let a = draft;
    const [s, e] = [a.points[0], a.points[a.points.length - 1]];
    const tiny = Math.hypot((e.x - s.x) * width, (e.y - s.y) * height) < 6;
    if (tiny) {
      if (a.kind === "player" || a.kind === "opponent") {
        // Click without drag: drop a default-size ring on the player.
        a = { ...a, points: [s, { x: s.x + 0.028, y: s.y }] };
      } else {
        setDraft(null);
        return;
      }
    }
    if (a.kind === "move" || a.kind === "freehand") a = { ...a, points: simplify(a.points) };
    const rest = a.kind === "player" ? annotations.filter((x) => x.kind !== "player") : annotations;
    commit([...rest, a]);
    setDraft(null);
  };

  const all = draft ? [...annotations, draft] : annotations;
  const cursor = readOnly ? "default" : tool === "eraser" ? "not-allowed" : "crosshair";

  return (
    <Stage
      width={width}
      height={height}
      style={{ cursor }}
      onMouseDown={onDown}
      onTouchStart={onDown}
      onMouseMove={onMove}
      onTouchMove={onMove}
      onMouseUp={onUp}
      onTouchEnd={onUp}
      onMouseLeave={onUp}
    >
      <Layer>
        {all.map((a) => (
          <Shape
            key={a.id}
            a={a}
            w={width}
            h={height}
            highlighted={tool === "eraser" && hover === a.id}
            onEnter={() => tool === "eraser" && setHover(a.id)}
            onLeave={() => setHover(null)}
            onErase={() => {
              if (tool !== "eraser" || readOnly) return;
              commit(annotations.filter((x) => x.id !== a.id));
              setHover(null);
            }}
          />
        ))}
      </Layer>
    </Stage>
  );
}

function Shape({ a, w, h, highlighted, onEnter, onLeave, onErase }: { a: Annotation; w: number; h: number; highlighted: boolean; onEnter: () => void; onLeave: () => void; onErase: () => void }) {
  const scale = Math.max(w, h) / 1280;
  const sw = Math.max(2.5, 4 * scale);
  const flat = a.points.flatMap((p) => [p.x * w, p.y * h]);
  const common = { onMouseEnter: onEnter, onMouseLeave: onLeave, onClick: onErase, onTap: onErase, opacity: highlighted ? 0.35 : 1, hitStrokeWidth: 18 };

  if (a.kind === "player" || a.kind === "opponent") {
    const s = STYLE[a.kind];
    const [c, e] = a.points;
    const r = Math.hypot((e.x - c.x) * w, (e.y - c.y) * h);
    return (
      <Group {...common}>
        <Ellipse x={c.x * w} y={c.y * h} radiusX={r} radiusY={r * 0.9} stroke={s.stroke} strokeWidth={sw} fill={s.fill} shadowColor="black" shadowBlur={6} shadowOpacity={0.5} />
        {a.kind === "player" && (
          <Label x={c.x * w} y={c.y * h - r * 0.9 - 6}>
            <Tag fill="#c6f432" pointerDirection="down" pointerWidth={8} pointerHeight={5} cornerRadius={2} />
            <Text text="SELECTED" fontSize={10} fontStyle="bold" padding={4} fill="#0b0c0d" letterSpacing={0.8} />
          </Label>
        )}
      </Group>
    );
  }
  if (a.kind === "zone") {
    const [p0, p1] = a.points;
    return (
      <Rect {...common} x={Math.min(p0.x, p1.x) * w} y={Math.min(p0.y, p1.y) * h} width={Math.abs(p1.x - p0.x) * w} height={Math.abs(p1.y - p0.y) * h} fill={STYLE.zone.fill} stroke={STYLE.zone.stroke} strokeWidth={sw * 0.6} />
    );
  }
  if (a.kind === "freehand") {
    return <Line {...common} points={flat} stroke={STYLE.freehand.stroke} strokeWidth={sw * 0.8} lineCap="round" lineJoin="round" tension={0.4} />;
  }
  const s = STYLE[a.kind];
  return (
    <Arrow
      {...common}
      points={flat}
      stroke={s.stroke}
      fill={s.stroke}
      strokeWidth={sw}
      pointerLength={16 * Math.max(scale, 0.7)}
      pointerWidth={14 * Math.max(scale, 0.7)}
      dash={a.kind === "pass" ? STYLE.pass.dash.map((d) => d * Math.max(scale, 0.7)) : undefined}
      tension={a.kind === "move" ? 0.35 : 0}
      lineCap="round"
      lineJoin="round"
      shadowColor="black"
      shadowBlur={6}
      shadowOpacity={0.45}
    />
  );
}
