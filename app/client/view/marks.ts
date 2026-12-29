/** The sizes that the Dimensions button shows: those of the sketches, and those read off the meshes. */
import type { Dimension, Point, Sketch } from "../api";
import { edgesOf, type Shown } from "../scene";
import { angle, inSpace, Model, polar, type P, type Space } from "../sketch/model";
import type { units } from "../units";

export type Drawn = { sketch: Sketch; space: Space };
export type Mark =
  /** From `a` to `b`, drawn `by` away from them. */
  | { kind: "length"; a: Point; b: Point; by: Point; text: string }
  /** A number at `at`, with an arrow to a circle. `across` is the other end of a diameter. */
  | { kind: "leader"; at: Point; to: Point; across?: Point; /** Of the circle. */ center: Point; text: string }
  | { kind: "text"; at: Point; text: string };

type Units = ReturnType<typeof units>;
const text = (u: Units, mm: number) => u.show(String(Math.round(mm * 100) / 100));
const plus = (a: Point, b: Point, by = 1) => a.map((v, i) => v + b[i] * by) as Point;
const minus = (a: Point, b: Point) => plus(a, b, -1);
const long = (a: Point) => Math.hypot(...a);

function drawnMark(u: Units, model: Model, space: Space, d: Dimension): Mark | undefined {
  const at = inSpace(space, d.at);
  if (d.t === "angle") return { kind: "text", at, text: `${d.v}°` };
  const e = d.e === undefined ? undefined : model.entity(d.e);
  if (d.t === "dia" || d.t === "rad") {
    if (e?.t !== "circle" && e?.t !== "arc") return undefined;
    const c = model.at(e.c), r = model.radius(e), th = angle(c, d.at);
    return {
      kind: "leader", at, center: inSpace(space, c), to: inSpace(space, polar(c, r, th)), across: d.t === "dia" ? inSpace(space, polar(c, -r, th)) : undefined,
      text: `${d.t === "dia" ? "⌀" : "R"} ${u.show(String(d.v))}`,
    };
  }
  if (d.t === "len" && e?.t !== "line") return undefined;
  const [a, b]: P[] = e?.t === "line" && d.t === "len" ? [model.at(e.a), model.at(e.b)] : [model.at(d.a!), model.at(d.b!)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const n: P = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  // As far to the side as the number was left in the sketch.
  const h = (d.at[0] - a[0]) * n[0] + (d.at[1] - a[1]) * n[1];
  const from = inSpace(space, a);
  return { kind: "length", a: from, b: inSpace(space, b), by: minus(inSpace(space, [a[0] + n[0] * h, a[1] + n[1] * h]), from), text: u.show(String(d.v)) };
}

/** The box around a part, the levels of its flat faces, and its round edges. */
function partMarks(u: Units, { view }: Shown): Mark[] {
  const mesh = view.mesh!;
  if (!mesh.triangles.length) return [];
  const low: Point = [Infinity, Infinity, Infinity], high: Point = [-Infinity, -Infinity, -Infinity];
  mesh.points.forEach((v, i) => {
    low[i % 3] = Math.min(low[i % 3], v + view.at[i % 3]);
    high[i % 3] = Math.max(high[i % 3], v + view.at[i % 3]);
  });
  // The core measures the true shape; the mesh cuts its curves short by a little.
  low.forEach((v, i) => ([low[i], high[i]] = [(v + high[i] - view.size[i]) / 2, (v + high[i] + view.size[i]) / 2]));
  const [x0, y0, z0] = low, [x1, y1, z1] = high;
  const out = Math.max(3, Math.max(x1 - x0, y1 - y0, z1 - z0) * 0.12);
  const marks: Mark[] = [];
  const length = (a: Point, b: Point, by: Point) => {
    const mm = long(minus(b, a));
    if (mm > 1e-3) marks.push({ kind: "length", a, b, by, text: text(u, mm) });
  };
  // Heights from one flat face to the next, as long as they are few.
  const flat = mesh.faces.filter((f) => f.flat && Math.abs(f.normal[2]) > 0.999).map((f) => f.offset * f.normal[2] + view.at[2]);
  const levels = [...new Set([z0, z1, ...flat].map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
  const steps = levels.length > 4 ? [z0, z1] : levels;
  steps.slice(1).forEach((z, i) => length([x0, y1, steps[i]], [x0, y1, z], [-out, 0, 0]));

  let widest = 0;
  // One diameter for each hole or boss (at its top), one radius of each size for the arcs.
  const circles = new Map<string, { along: number; mark: Mark }>();
  edgesOf(mesh).forEach(({ points }, i) => {
    if (mesh.edges[i].kind !== 1 || points.length < 3) return;
    const c = mesh.edges[i].center;
    const p = points.map((v) => v.toArray() as Point);
    const first = minus(p[0], c), r = long(first);
    const full = long(minus(p[0], p[p.length - 1])) < 1e-3;
    const second = minus(p[Math.floor((p.length - 1) / (full ? 4 : 1))], c);
    let axis: Point = [first[1] * second[2] - first[2] * second[1], first[2] * second[0] - first[0] * second[2], first[0] * second[1] - first[1] * second[0]];
    const size = long(axis);
    if (size < 1e-9 || r < 1e-3) return;
    axis = axis.map((v) => v / size) as Point;
    if (full && Math.abs(axis[2]) > 0.999) widest = Math.max(widest, 2 * r);
    if (axis[2] + axis[1] * 1e-3 + axis[0] * 1e-6 < 0) axis = axis.map((v) => -v) as Point;
    const along = c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2];
    const key = full ? [r, ...axis, ...plus(c, axis, -along)].map((v) => v.toFixed(2)).join() : `arc ${r.toFixed(2)}`;
    if ((circles.get(key)?.along ?? -Infinity) >= along) return;
    const to = plus(p[Math.floor((p.length - 1) * (full ? 0.375 : 0.5))], view.at);
    const at = plus(to, minus(to, plus(c, view.at)), out / r);
    const round = u.circle(String(Math.round(r * 200) / 100));
    const label = full ? `${round.label === "Radius" ? "R" : "⌀"} ${round.value}` : `R ${text(u, r)}`;
    circles.set(key, { along, mark: { kind: "leader", at, to, center: plus(c, view.at), text: label } });
  });
  // A round part says its diameter: the sides of its box would say it twice more.
  if (Math.abs(widest - view.size[0]) > 0.01 || Math.abs(widest - view.size[1]) > 0.01) {
    length([x0, y0, z0], [x1, y0, z0], [0, -out, 0]);
    length([x1, y0, z0], [x1, y1, z0], [out, 0, 0]);
  }
  return [...marks, ...[...circles.values()].slice(0, 40).map((c) => c.mark)];
}

/** Whether two marks say the same size of the same thing. */
function same(a: Mark, b: Mark) {
  if (a.kind === "length" && b.kind === "length") {
    const u = minus(a.b, a.a), v = minus(b.b, b.a);
    return Math.abs(long(u) - long(v)) < 0.01 && Math.abs(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) > 0.999 * long(u) * long(v);
  }
  if (a.kind !== "leader" || b.kind !== "leader" || a.text !== b.text) return false;
  // Along one line of the world, as a hole is from the circle that it was cut with.
  return minus(a.center, b.center).filter((v) => Math.abs(v) > 0.01).length <= 1;
}

export function marksOf(u: Units, shown: Shown[], sketches: Drawn[]): Mark[] {
  const drawn = sketches.flatMap(({ sketch, space }) => {
    const model = new Model(sketch);
    return sketch.dimensions.flatMap((d) => drawnMark(u, model, space, d) ?? []);
  });
  // The sketch's own dimension wins over the same size read off a part.
  const read = shown.filter((s) => !s.ghost).flatMap((s) => partMarks(u, s));
  return [...read.filter((mark) => !drawn.some((own) => same(own, mark))), ...drawn];
}
