/** The arrows, squares and rings of a move, on the model: drag them, or type in the box beside them. */
import { useEffect, useReducer, useRef, useState, type PointerEvent as Pointer } from "react";
import type { Point } from "../api";
import type { Viewport } from "../scene";
import { useUnits } from "../units";

/** Text as it is saved: a number of mm or degrees, or a formula. */
export type Free = { x: string; y: string; z: string; rx: string; ry: string; rz: string };

type Props = {
  viewport: Viewport;
  /** Where the arrows stand before the move. */
  at: Point;
  /** Points that the arrows can be put on. */
  snaps: Point[];
  value: Free;
  onChange: (change: Partial<Free>) => void;
  onPivot: (at: Point) => void;
  onAccept: () => void;
  onCancel: () => void;
};

const AXES = ["x", "y", "z"] as const;
const TURNS = ["rx", "ry", "rz"] as const;
const COLORS = ["#e5786f", "#3a9d5d", "#6ea0ff"];
/** The handles' red is deeper than the labels', to stand out on a red part. */
const HANDLES = ["#c1121f", COLORS[1], COLORS[2]];
/** The length of an arrow, in pixels. */
const ARM = 84;
const UNIT: Point[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

type Screen = [number, number];
/** A handle: an arrow or a ring of an axis, the square across it, or the ball. */
type Handle = { kind: "move" | "plane" | "turn" | "free" | "pivot"; axis: number };
type Drag = Handle & { x: number; y: number; from: [number, number, number]; spin: number; ways: Screen[]; center: Screen };

/** The distances along `u` and `v` that show as `s` on the screen. Nothing when the plane is seen edge on. */
function inPlane(u: Screen, v: Screen, s: Screen): Screen | undefined {
  const det = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(det) < 0.05 * Math.hypot(...u) * Math.hypot(...v)) return undefined;
  return [(s[0] * v[1] - s[1] * v[0]) / det, (u[0] * s[1] - u[1] * s[0]) / det];
}

export function Triad({ viewport, at, snaps, value, onChange, onPivot, onAccept, onCancel }: Props) {
  const u = useUnits();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => viewport.drawn(redraw), [viewport]);
  const [drafts, setDrafts] = useState<Partial<Record<keyof Free, string>>>({});
  const drag = useRef<Drag>(undefined);

  const moved = AXES.map((a, i) => at[i] + (Number(value[a]) || 0)) as Point;
  const center = viewport.project(moved);
  if (!center) return null;
  const add = (p: Point, way: Point, by: number) => p.map((v, i) => v + way[i] * by) as Point;
  /** How 1 mm along each axis shows, in pixels. */
  const ways = UNIT.map((way) => {
    const to = viewport.project(add(moved, way, 10)) ?? center;
    return [(to[0] - center[0]) / 10, (to[1] - center[1]) / 10] as Screen;
  });
  // One axis at least is mostly across the view, so this keeps the arrows about the same size.
  const size = ARM / (Math.max(...ways.map((w) => Math.hypot(...w))) || 1);
  const point = (p: Point) => (viewport.project(p) ?? center).join(",");
  const along = (i: number, by: number) => point(add(moved, UNIT[i], by * size));
  const on = (i: number, a: number, b: number) => point(add(add(moved, UNIT[(i + 1) % 3], a * size), UNIT[(i + 2) % 3], b * size));
  const ring = (i: number) => Array.from({ length: 17 }, (_, k) => {
    const t = 0.2 + (k / 16) * (Math.PI / 2 - 0.4);
    return on(i, Math.cos(t) * 0.68, Math.sin(t) * 0.68);
  }).join(" ");

  const set = (change: Partial<Free>) => (setDrafts({}), onChange(change));
  const rounded = (v: number, step: number) => String(Math.round(Math.round(v / step) * step * 1e4) / 1e4);

  const down = (handle: Handle) => (e: Pointer<Element>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const kind = handle.kind === "free" && e.altKey ? "pivot" : handle.kind;
    const spin = Number(value[TURNS[handle.axis]]) || 0;
    const from = AXES.map((a) => Number(value[a]) || 0) as [number, number, number];
    drag.current = { ...handle, kind, x: e.clientX, y: e.clientY, from, spin, ways, center };
  };

  const move = (e: Pointer<Element>) => {
    const d = drag.current;
    if (!d) return;
    const by: Screen = [e.clientX - d.x, e.clientY - d.y];
    const step = e.ctrlKey ? 0.1 : u.snap;
    const i = d.axis, j = (i + 1) % 3, k = (i + 2) % 3;
    if (d.kind === "move") {
      const way = d.ways[i], long = way[0] * way[0] + way[1] * way[1];
      // Seen end on, there is nothing to drag along.
      if (long * size * size < 16) return;
      set({ [AXES[i]]: rounded(d.from[i] + (by[0] * way[0] + by[1] * way[1]) / long, step) });
    } else if (d.kind === "plane") {
      const found = inPlane(d.ways[j], d.ways[k], by);
      if (found) set({ [AXES[j]]: rounded(d.from[j] + found[0], step), [AXES[k]]: rounded(d.from[k] + found[1], step) });
    } else if (d.kind === "turn") {
      // The angle of the pointer around the arrows, in the plane of the ring.
      const box = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect();
      const angle = (x: number, y: number) => {
        const found = inPlane(d.ways[j], d.ways[k], [x - box.left - d.center[0], y - box.top - d.center[1]]);
        return found && (Math.atan2(found[1], found[0]) * 180) / Math.PI;
      };
      const a = angle(d.x, d.y), b = angle(e.clientX, e.clientY);
      if (a === undefined || b === undefined) return;
      let turned = d.spin + b - a;
      turned -= Math.round(turned / 360) * 360;
      set({ [TURNS[i]]: rounded(turned, e.ctrlKey ? 1 : 15) });
    } else if (d.kind === "free") {
      // The shortest move that shows as the drag: it stays in the plane of the screen.
      const [a, b, c] = d.ways;
      const xx = a[0] ** 2 + b[0] ** 2 + c[0] ** 2, yy = a[1] ** 2 + b[1] ** 2 + c[1] ** 2, xy = a[0] * a[1] + b[0] * b[1] + c[0] * c[1];
      const det = xx * yy - xy * xy;
      if (!det) return;
      const p = (yy * by[0] - xy * by[1]) / det, q = (xx * by[1] - xy * by[0]) / det;
      const next = d.ways.map((w, n) => rounded(d.from[n] + w[0] * p + w[1] * q, step));
      set({ x: next[0], y: next[1], z: next[2] });
    } else {
      const box = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect();
      let best: Point | undefined, near = 30;
      for (const snap of snaps) {
        const shown = viewport.project(add(snap, d.from, 1));
        const far = shown ? Math.hypot(shown[0] - (e.clientX - box.left), shown[1] - (e.clientY - box.top)) : near;
        if (far < near) (near = far), (best = snap);
      }
      if (best) onPivot(best);
    }
  };

  const handle = (h: Handle, label: string) => ({ "aria-label": label, onPointerDown: down(h), onPointerMove: move, onPointerUp: () => (drag.current = undefined) });
  const field = (key: keyof Free, label: string, color: string) => (
    <label key={key}>
      <b style={{ color }}>{label}</b>
      <input
        aria-label={`${label} on the model`}
        spellCheck={false}
        autoComplete="off"
        value={drafts[key] ?? (key.length > 1 ? value[key] : u.show(value[key]))}
        onChange={(e) => {
          const text = e.target.value;
          setDrafts({ [key]: text });
          if (text.trim()) onChange({ [key]: key.length > 1 ? text : u.read(text) });
        }}
        onBlur={() => setDrafts({})}
        onKeyDown={(e) => {
          if (e.key === "Enter") onAccept();
          if (e.key === "Escape") onCancel();
          e.stopPropagation();
        }}
      />
    </label>
  );

  return (
    <>
      <svg className="triad">
        {AXES.map((axis, i) => (
          <g key={axis} style={{ color: HANDLES[i] }}>
            <polygon className="square" points={[on(i, 0.18, 0.18), on(i, 0.42, 0.18), on(i, 0.42, 0.42), on(i, 0.18, 0.42)].join(" ")} {...handle({ kind: "plane", axis: i }, `Move across ${axis.toUpperCase()}`)} />
            <polyline className="rim" points={ring(i)} />
            <polyline className="ring" points={ring(i)} />
            <polyline className="grab" points={ring(i)} {...handle({ kind: "turn", axis: i }, `Rotate about ${axis.toUpperCase()}`)} />
            <polyline className="rim" points={`${point(moved)} ${along(i, 1)}`} />
            <polyline className="shaft" points={`${point(moved)} ${along(i, 1)}`} />
            <circle className="tip" cx={along(i, 1).split(",")[0]} cy={along(i, 1).split(",")[1]} r={7} {...handle({ kind: "move", axis: i }, `Move along ${axis.toUpperCase()}`)} />
          </g>
        ))}
        <circle className="ball" cx={center[0]} cy={center[1]} r={7} {...handle({ kind: "free", axis: 0 }, "Move freely")} />
      </svg>
      <div className="values setting moving" style={{ left: center[0] + 40, top: center[1] + 56 }}>
        {AXES.map((a, i) => field(a, a.toUpperCase(), COLORS[i]))}
        {TURNS.map((t, i) => value[t] !== "0" && field(t, `${AXES[i].toUpperCase()}°`, COLORS[i]))}
        <button className="ok" title="Accept (Enter)" aria-label="Accept move" onClick={onAccept}>✓</button>
        <button title="Cancel (Esc)" aria-label="Cancel move" onClick={onCancel}>✕</button>
      </div>
    </>
  );
}
