/** The drawing itself: grid, rulers, geometry, constraints, dimensions, and what the pointer is about to do. */
import type { ReactNode } from "react";
import type { Dimension } from "../api";
import { useUnits } from "../units";
import { angle, dist, polar, type Model, type P } from "./model";
import { regions } from "./cross";

export type View = { x: number; y: number; z: number; w: number; h: number };
export const toScreen = (v: View, [x, y]: P): P => [v.w / 2 + (x - v.x) * v.z, v.h / 2 - (y - v.y) * v.z];
export const toPlane = (v: View, [x, y]: P): P => [(x - v.w / 2) / v.z + v.x, -(y - v.h / 2) / v.z + v.y];

export const path = (v: View, points: P[], close = false) =>
  points.map((p, i) => `${i ? "L" : "M"}${toScreen(v, p).map((n) => n.toFixed(1)).join(" ")}`).join("") + (close ? "Z" : "");

const MARKS = { horiz: "H", vert: "V", par: "∥", perp: "⊥", equal: "=" };
const RULER = 20;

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
  const [x, y] = toScreen(view, at), r = 34, t = (degrees * Math.PI) / 180;
  return (
    <>
      <path d={`M${x} ${y}h50`} strokeDasharray="3 3" />
      <path d={`M${x + r} ${y}A${r} ${r} 0 ${degrees > 180 ? 1 : 0} 0 ${x + r * Math.cos(t)} ${y - r * Math.sin(t)}`} />
      <text x={x + (r + 18) * Math.cos(t / 2)} y={y - (r + 18) * Math.sin(t / 2)}>{Math.round(degrees * 100) / 100}°</text>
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

function Rulers({ view, mouse }: { view: View; mouse: P }) {
  const u = useUnits();
  // Ticks are round numbers of the chosen unit.
  const major = ([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => s * u.factor * view.z >= 48) ?? 1000) * u.factor, minor = major / 5;
  const m = toScreen(view, mouse);
  let ticks = "";
  const labels: ReactNode[] = [];
  const from = toPlane(view, [0, view.h]), to = toPlane(view, [view.w, 0]);
  for (let i = Math.ceil(from[0] / minor); i * minor < to[0]; i++) {
    const x = toScreen(view, [i * minor, 0])[0], big = i % 5 === 0;
    ticks += `M${x} ${RULER}v${big ? -9 : -4}`;
    if (big && x > RULER + 8) labels.push(<text key={`x${i}`} x={x + 2} y={9}>{u.show(String(i * minor))}</text>);
  }
  for (let i = Math.ceil(from[1] / minor); i * minor < to[1]; i++) {
    const y = toScreen(view, [0, i * minor])[1], big = i % 5 === 0;
    ticks += `M${RULER} ${y}h${big ? -9 : -4}`;
    if (big && y > RULER + 8) labels.push(<text key={`y${i}`} transform={`translate(9 ${y - 2}) rotate(-90)`}>{u.show(String(i * minor))}</text>);
  }
  return (
    <g className="ruler">
      <rect width={view.w} height={RULER} />
      <rect width={RULER} height={view.h} />
      <path d={ticks} />
      {labels}
      <path className="at" d={`M${m[0]} 0v${RULER}M0 ${m[1]}h${RULER}`} />
      <text x={3} y={13}>{u.unit}</text>
    </g>
  );
}

type Props = { view: View; model: Model; mouse: P; selected: { e?: number; pt?: number }[]; children?: ReactNode; under?: ReactNode };

export function Canvas({ view, model, mouse, selected, children, under }: Props) {
  const u = useUnits();
  let step = u.grid(0) * view.z;
  while (step < 12) step *= 5;
  const [ox, oy] = toScreen(view, [0, 0]);
  let grid = "";
  for (let x = ((ox % step) + step) % step; x < view.w; x += step) grid += `M${x} 0V${view.h}`;
  for (let y = ((oy % step) + step) % step; y < view.h; y += step) grid += `M0 ${y}H${view.w}`;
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
      <path className="axis" d={`M0 ${oy}H${view.w}M${ox} 0V${view.h}`} />
      <circle className="origin" cx={ox} cy={oy} r={3} />
      {under}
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
      <Rulers view={view} mouse={mouse} />
    </>
  );
}
