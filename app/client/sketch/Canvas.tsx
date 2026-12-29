/** The drawing itself: grid, rulers, geometry, constraints, dimensions, and what the pointer is about to do. */
import type { ReactNode } from "react";
import type { Dimension } from "../api";
import { useUnits } from "../units";
import { angle, dist, polar, type Model, type P } from "./model";
import { regions } from "./cross";

/** How the plane of the sketch shows in the 3D view. `z` is pixels per mm. */
export type View = { z: number; w: number; h: number; to: (p: P) => P; from: (px: P) => P };
export const toScreen = (v: View, p: P): P => v.to(p);
export const toPlane = (v: View, px: P): P => v.from(px);

export const path = (v: View, points: P[], close = false) =>
  points.map((p, i) => `${i ? "L" : "M"}${toScreen(v, p).map((n) => n.toFixed(1)).join(" ")}`).join("") + (close ? "Z" : "");

const MARKS = { horiz: "H", vert: "V", par: "∥", perp: "⊥", equal: "=" };

/** A size beside the line from a to b, `off` pixels away. */
export function Measure({ view, a, b, text, off = 22, id }: { view: View; a: P; b: P; text: string; off?: number; id?: number }) {
  const A = toScreen(view, a), B = toScreen(view, b), L = dist(A, B);
  if (L < 4) return null;
  const n = [(-(B[1] - A[1]) / L) * off, ((B[0] - A[0]) / L) * off];
  const C: P = [A[0] + n[0], A[1] + n[1]], D: P = [B[0] + n[0], B[1] + n[1]];
  return (
    <>
      <path d={`M${A}L${C}M${B}L${D}`} />
      <line x1={C[0]} y1={C[1]} x2={D[0]} y2={D[1]} markerStart="url(#arrow)" markerEnd="url(#arrow)" />
      <text data-dim={id} x={(C[0] + D[0]) / 2} y={(C[1] + D[1]) / 2 + 4}>{text}</text>
    </>
  );
}

export function AngleMark({ view, at, degrees }: { view: View; at: P; degrees: number }) {
  // Measured on the plane, so that it stays true when the view is turned.
  const r = 34 / view.z, t = (degrees * Math.PI) / 180;
  const [x, y] = toScreen(view, at);
  const [lx, ly] = toScreen(view, polar(at, r * 1.5, t / 2));
  return (
    <>
      <path d={`M${x} ${y}L${toScreen(view, polar(at, r * 1.5, 0))}`} strokeDasharray="3 3" />
      <path d={path(view, Array.from({ length: 25 }, (_, i) => polar(at, r, (t * i) / 24)))} />
      <text x={lx} y={ly}>{Math.round(degrees * 100) / 100}°</text>
    </>
  );
}

function DimensionMark({ view, model, d }: { view: View; model: Model; d: Dimension }) {
  const u = useUnits();
  const e = d.e === undefined ? undefined : model.entity(d.e);
  const [tx, ty] = toScreen(view, d.at);
  if (d.t === "angle") return <text data-dim={d.id} x={tx} y={ty}>{d.v}°</text>;
  if (d.t === "dia" || d.t === "rad") {
    if (e?.t !== "circle" && e?.t !== "arc") return null;
    const c = model.at(e.c), r = model.radius(e), th = angle(c, d.at);
    const far = toScreen(view, polar(c, r, th));
    const near = toScreen(view, d.t === "dia" ? polar(c, -r, th) : c);
    return (
      <>
        <line x1={near[0]} y1={near[1]} x2={far[0]} y2={far[1]} markerEnd="url(#arrow)" />
        <line x1={far[0]} y1={far[1]} x2={tx} y2={ty} />
        <text data-dim={d.id} x={tx} y={ty + 4}>{d.t === "dia" ? "⌀" : "R"}{u.show(String(d.v))}</text>
      </>
    );
  }
  let a: P, b: P;
  if (d.t === "len") {
    if (e?.t !== "line") return null;
    [a, b] = [model.at(e.a), model.at(e.b)];
  } else [a, b] = [model.at(d.a!), model.at(d.b!)];
  const L = dist(a, b) || 1;
  const h = (d.at[0] - a[0]) * (-(b[1] - a[1]) / L) + (d.at[1] - a[1]) * ((b[0] - a[0]) / L);
  const off = Math.abs(h) * view.z < 14 ? 18 * (h < 0 ? -1 : 1) : h * view.z;
  // Screen y points down, so the side flips.
  return <Measure view={view} a={a} b={b} off={-off} text={u.show(String(d.v))} id={d.id} />;
}

type Props = { view: View; model: Model; selected: { e?: number; pt?: number }[]; children?: ReactNode };

export function Canvas({ view, model, selected, children }: Props) {
  const u = useUnits();
  let step = u.grid(0);
  // The part of the plane that is in view, not without end when it is seen nearly edge on.
  const corners = [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]].map((c) => toPlane(view, c as P));
  const middle = toPlane(view, [view.w / 2, view.h / 2]);
  const reach = (2 * Math.hypot(view.w, view.h)) / view.z;
  const range = (i: 0 | 1) => [Math.max(middle[i] - reach, Math.min(...corners.map((c) => c[i]))), Math.min(middle[i] + reach, Math.max(...corners.map((c) => c[i])))];
  const [x0, x1] = range(0), [y0, y1] = range(1);
  while (step * view.z < 12 || (x1 - x0 + y1 - y0) / step > 600) step *= 5;
  const line = (a: P, b: P) => path(view, [a, b]);
  let grid = "";
  for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) grid += line([x, y0], [x, y1]);
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) grid += line([x0, y], [x1, y]);
  const [ox, oy] = toScreen(view, [0, 0]);
  const marks = new Map<number, Set<string>>();
  for (const c of model.constraints) {
    for (const id of [c.e, c.f]) if (id !== undefined && model.line(id)) marks.set(id, (marks.get(id) ?? new Set()).add(MARKS[c.t]));
  }
  return (
    <>
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0 1L7 4L0 7Z" fill="currentColor" /></marker>
      </defs>
      <path className="grid" d={grid} />
      <path className="axis" d={line([x0, 0], [x1, 0]) + line([0, y0], [0, y1])} />
      <circle className="origin" cx={ox} cy={oy} r={3} />
      {regions(model).map((r, i) => <path key={i} className="fill" fillRule="evenodd" d={[r.outer, ...r.holes].map((l) => path(view, l, true)).join("")} />)}
      {model.entities.map((e) =>
        e.t === "point" ? null : <path key={e.id} className={`l${e.cons ? " cons" : ""}${selected.some((s) => s.e === e.id) ? " sel" : ""}`} d={path(view, model.samples(e))} />,
      )}
      {[...marks].map(([id, list]) => {
        const e = model.line(id)!, a = model.at(e.a), b = model.at(e.b);
        const [x, y] = toScreen(view, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        return <text key={id} className="mark" x={x + 4} y={y - 4}>{[...list].join("")}</text>;
      })}
      {[...model.points.keys()].map((id) => {
        const [x, y] = toScreen(view, model.at(id));
        return <circle key={id} className={selected.some((s) => s.pt === id) ? "pt sel" : "pt"} cx={x} cy={y} r={3} />;
      })}
      <g className="dim">{model.dimensions.map((d) => <DimensionMark key={d.id} view={view} model={model} d={d} />)}</g>
      {children}
    </>
  );
}
