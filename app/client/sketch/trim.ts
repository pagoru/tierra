/** Trim: removes the piece of a curve up to the nearest crossing on each side, as Onshape does. */
import type { Constraint, Entity } from "../api";
import { curve, curves, meets } from "./cross";
import { dist, TAU, turn, type Model, type P } from "./model";

/** What a click at a place would remove. `lo` and `hi` are along the curve; without them, all of it goes. */
export type Piece = { id: number; lo?: number; hi?: number; points: P[] };

/** How far along a full turn is still the same place. */
const SAME = 1e-5;

export function piece(model: Model, m: P, reach: number): Piece | undefined {
  let best: { e: Entity; off: number } | undefined;
  for (const e of model.entities) {
    if (e.t === "point") {
      if (dist(model.at(e.c), m) < reach) return { id: e.id, points: [] };
      continue;
    }
    const f = curve(model, e);
    const t = f?.param(m, reach);
    if (t === undefined) continue;
    const off = dist(f!.at(t), m);
    if (!best || off < best.off) best = { e, off };
  }
  if (!best) return;
  const e = best.e, f = curve(model, e)!;
  const whole = { id: e.id, points: model.samples(e) };
  // Only lines, circles, arcs and ellipses can be saved in pieces.
  if (!splits(e)) return whole;
  const t = f.param(m, reach)!;
  const cuts = curves(model)
    .filter((g) => g.e !== e)
    .flatMap((g) => meets(f, g))
    .flatMap((p) => f.param(p) ?? [])
    .sort((a, b) => a - b)
    .filter((v, i, all) => !i || v - all[i - 1] > SAME);
  const between = (lo: number, hi: number) => {
    const span = turn((hi - lo) * TAU) / TAU;
    const long = f.closed ? span : hi - lo;
    return { id: e.id, lo, hi, points: Array.from({ length: 65 }, (_, i) => f.at(f.closed ? (lo + (long * i) / 64) % 1 : lo + (long * i) / 64)) };
  };
  if (f.closed) {
    const round = cuts.map((v) => v % 1).sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > SAME);
    // Just before the start and at the start are one place.
    if (round.length > 1 && round[0] + 1 - round.at(-1)! <= SAME) round.pop();
    if (round.length < 2) return whole;
    return between([...round].reverse().find((v) => v < t) ?? round.at(-1)!, round.find((v) => v > t) ?? round[0]);
  }
  const inner = cuts.filter((v) => v > SAME && v < 1 - SAME);
  if (!inner.length) return whole;
  return between([...inner].reverse().find((v) => v < t) ?? 0, inner.find((v) => v > t) ?? 1);
}

const splits = (e: Entity) => e.t === "line" || e.t === "circle" || e.t === "arc" || e.t === "ellipse";

export function trim(model: Model, { id, lo, hi }: Piece) {
  const e = model.entity(id)!;
  if (lo === undefined || hi === undefined || (e.t !== "line" && e.t !== "circle" && e.t !== "arc" && e.t !== "ellipse")) return model.remove(id);
  const f = curve(model, e)!;
  // The cut ends at a point that is already there, if there is one.
  const place = (t: number) => {
    const p = f.at(t);
    return [...model.points.keys()].find((i) => dist(model.at(i), p) < 1e-3) ?? model.point(p);
  };
  if (e.t === "circle" || (e.t === "ellipse" && e.a === undefined)) {
    const ends = { a: place(hi), b: place(lo) };
    const made = e.t === "circle" ? { id, t: "arc" as const, c: e.c, ...ends, cons: e.cons } : { ...e, ...ends };
    model.entities[model.entities.indexOf(e)] = made;
    return model.sweep();
  }
  const ends = [
    lo > 0 ? [e.a!, place(lo)] : undefined,
    hi < 1 ? [place(hi), e.b!] : undefined,
  ].flatMap((p) => (p && p[0] !== p[1] ? [p] : []));
  if (!ends.length) return model.remove(id);
  // The first piece keeps the id, and with it the constraints. A second one is level or upright too.
  [e.a, e.b] = ends[0] as [number, number];
  if (ends[1]) {
    const { id: _, ...shape } = e;
    const made = model.add({ ...shape, a: ends[1][0], b: ends[1][1] });
    const level = model.constraints.filter((c: Constraint) => c.e === id && (c.t === "horiz" || c.t === "vert"));
    model.constraints.push(...level.map((c) => ({ ...c, e: made.id })));
  }
  // A length is no longer true, and neither is being as long as another.
  if (e.t === "line") {
    model.dimensions = model.dimensions.filter((d) => !(d.t === "len" && d.e === id));
    model.constraints = model.constraints.filter((c) => !(c.t === "equal" && (c.e === id || c.f === id)));
  }
  model.sweep();
}
