/** Tools that change what is drawn: offset, fillet, chamfer, extend, split, mirror, patterns and transform. */
import type { Entity } from "../api";
import { angle, crossing, dist, onSegment, pointsOf, polar, RAD, rotated, side, turn, type Model, type P } from "./model";
import { typed, type Field, type Locked } from "./draw";
import type { DistributiveEntity } from "./types";

export const MODIFY = ["offset", "fillet", "chamfer", "extend", "split", "mirror", "lpat", "cpat", "transform"];
export const COPIES = ["lpat", "cpat", "transform"];

/** What a modify tool works on. */
export type Target = { e?: number; pt?: number; at?: number; end?: "a" | "b" };

const value = (locked: Locked, k: string, v: number) => (k in locked && !Number.isNaN(typed(locked[k])) ? typed(locked[k]) : v);

export function fields(tool: string, target: Target | undefined, picked: number, locked: Locked): Field[] {
  const out: Field[] = [];
  const F = (k: string, label: string, v: number, unit = "mm") => out.push({ k, label, v: Math.round(value(locked, k, v) * 100) / 100, unit });
  if (target) {
    if (tool === "offset") F("d", "Distance", 5);
    if (tool === "fillet") F("r", "Radius", 5);
    if (tool === "chamfer") F("d", "Distance", 5);
    if (tool === "extend") F("l", "Extend by", 10);
    if (tool === "split") F("p", "At", target.at!);
  }
  if (picked && tool === "lpat") {
    F("nx", "Count X", 3, "");
    F("dx", "Spacing X", 20);
    F("ny", "Count Y", 1, "");
    F("dy", "Spacing Y", 20);
  }
  if (picked && tool === "cpat") {
    F("n", "Count", 6, "");
    F("a", "Total angle", 360, "°");
    F("x", "Center X", 0);
    F("y", "Center Y", 0);
  }
  if (picked && tool === "transform") {
    F("dx", "Move X", 0);
    F("dy", "Move Y", 0);
    F("a", "Rotate", 0, "°");
    F("k", "Scale", 1, "×");
  }
  return out;
}

/** The lines that are joined to this one, itself included. */
export function chain(model: Model, id: number): number[] {
  const found = new Set([id]);
  for (let grew = model.line(id) !== undefined; grew; ) {
    grew = false;
    const used = new Set([...found].flatMap((i) => pointsOf(model.entity(i)!)));
    for (const e of model.entities) {
      if (e.t === "line" && !found.has(e.id) && (used.has(e.a) || used.has(e.b))) {
        found.add(e.id);
        grew = true;
      }
    }
  }
  return [...found];
}

/** The line or chain of lines, moved sideways towards `m`. */
function offsetPath(model: Model, id: number, d: number, m: P): { points: P[]; closed: boolean } | undefined {
  if (!model.line(id)) return;
  const lines = chain(model, id).map((i) => model.line(i)!);
  let at = lines.flatMap((e) => [e.a, e.b]).find((p) => model.linesAt(p).length === 1) ?? lines[0].a;
  const left = new Set(lines), ids = [at];
  while (left.size) {
    const next = [...left].find((e) => e.a === at || e.b === at);
    if (!next) break;
    left.delete(next);
    at = next.a === at ? next.b : next.a;
    ids.push(at);
  }
  const closed = ids.length > 2 && ids[0] === ids.at(-1);
  const q = ids.map((i) => model.at(i));
  const segments = q.slice(1).map((b, i): [P, P] => [q[i], b]);
  const near = segments.reduce((best, s) => (dist(m, onSegment(...s, m)) < dist(m, onSegment(...best, m)) ? s : best));
  const s = side(...near, m);
  const moved = segments.map(([a, b]): [P, P] => [polar(a, s * d, angle(a, b) + Math.PI / 2), polar(b, s * d, angle(a, b) + Math.PI / 2)]);
  // Where two moved lines meet, taken as endless.
  const corner = ([a, b]: [P, P], [c, e]: [P, P]): P => {
    const far = (x: P, y: P): [P, P] => [polar(x, -1e5, angle(x, y)), polar(y, 1e5, angle(x, y))];
    return crossing(...far(a, b), ...far(c, e)) ?? b;
  };
  const points = closed
    ? moved.map((seg, i) => corner(moved[(i + moved.length - 1) % moved.length], seg))
    : [moved[0][0], ...moved.slice(1).map((seg, i) => corner(moved[i], seg)), moved.at(-1)![1]];
  return { points, closed };
}

function rounded(model: Model, pt: number, v: number, fillet: boolean) {
  const lines = model.linesAt(pt);
  if (lines.length !== 2 || !(v > 0)) return;
  const o = model.at(pt), ends = lines.map((e) => model.at(e.a === pt ? e.b : e.a)), th = ends.map((p) => angle(o, p));
  let between = turn(th[1] - th[0]);
  if (between > Math.PI) between = 2 * Math.PI - between;
  const t = fillet ? v / Math.tan(between / 2) : v;
  if (!(between > 1e-3) || t >= Math.min(...ends.map((p) => dist(o, p)))) return;
  const points = th.map((a) => polar(o, t, a));
  if (!fillet) return { lines, points };
  const bisector = Math.atan2(Math.sin(th[0]) + Math.sin(th[1]), Math.cos(th[0]) + Math.cos(th[1]));
  const c = polar(o, v / Math.sin(between / 2), bisector);
  const swapped = turn(angle(c, points[1]) - angle(c, points[0])) > Math.PI;
  return { lines, points, arc: { c, r: v, swapped } };
}

/** A moved, turned, scaled or mirrored copy. */
function copy(model: Model, e: Entity, f: (p: P) => P, scale = 1, flip = false) {
  const made = new Map<number, number>();
  const point = (i: number) => made.get(i) ?? made.set(i, model.point(f(model.at(i)))).get(i)!;
  const direction = (a: number) => angle(f([0, 0]), f([Math.cos(a), Math.sin(a)]));
  let next: DistributiveEntity;
  switch (e.t) {
    case "line": next = { t: "line", a: point(e.a), b: point(e.b) }; break;
    case "arc": next = { t: "arc", c: point(e.c), a: point(flip ? e.b : e.a), b: point(flip ? e.a : e.b) }; break;
    case "circle": next = { t: "circle", c: point(e.c), r: e.r * scale }; break;
    case "ellipse": {
      // Mirrored, an elliptical arc runs the other way, so its ends change places.
      const ends = e.a === undefined ? {} : { a: point(flip ? e.b! : e.a), b: point(flip ? e.a : e.b!) };
      next = { t: "ellipse", c: point(e.c), rx: e.rx * scale, ry: e.ry * scale, rot: direction(e.rot), ...ends };
      break;
    }
    case "point": next = { t: "point", c: point(e.c) }; break;
    default: next = { t: e.t, ids: e.ids.map(point) };
  }
  return model.add({ ...next, cons: e.cons });
}

/** The moves that a pattern or transform makes, one for each copy. */
function moves(model: Model, tool: string, ids: number[], locked: Locked): { f: (p: P) => P; scale: number }[] {
  const V = (k: string, v: number) => value(locked, k, v);
  const out: { f: (p: P) => P; scale: number }[] = [];
  if (!ids.length) return out;
  if (tool === "lpat") {
    const nx = Math.min(30, Math.round(V("nx", 3))), ny = Math.min(30, Math.round(V("ny", 1))), dx = V("dx", 20), dy = V("dy", 20);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (i || j) out.push({ f: (p) => [p[0] + i * dx, p[1] + j * dy], scale: 1 });
  }
  if (tool === "cpat") {
    const n = Math.min(60, Math.round(V("n", 6))), total = V("a", 360), c: P = [V("x", 0), V("y", 0)];
    const each = (total / (total >= 360 ? n : Math.max(1, n - 1))) * RAD;
    for (let i = 1; i < n; i++) out.push({ f: (p) => rotated(p, c, i * each), scale: 1 });
  }
  if (tool === "transform") {
    const dx = V("dx", 0), dy = V("dy", 0), a = V("a", 0) * RAD, k = V("k", 1);
    const all = ids.flatMap((i) => model.samples(model.entity(i)!));
    const c = [0, 1].map((i) => (all.length ? (Math.min(...all.map((p) => p[i])) + Math.max(...all.map((p) => p[i]))) / 2 : 0)) as P;
    if (k > 0) {
      out.push({
        scale: k,
        f: (p) => {
          const q = rotated([c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k], c, a);
          return [q[0] + dx, q[1] + dy];
        },
      });
    }
  }
  return out;
}

export function mirror(model: Model, axis: number, ids: number[]) {
  const line = model.line(axis)!;
  const a = model.at(line.a), th = angle(a, model.at(line.b));
  const f = (p: P): P => {
    const q = rotated(p, a, -th);
    return rotated([q[0], 2 * a[1] - q[1]], a, th);
  };
  for (const id of ids.filter((i) => i !== axis)) copy(model, model.entity(id)!, f, 1, true);
}

/** Does the change, or says why it cannot. */
export function apply(model: Model, tool: string, target: Target | undefined, ids: number[], locked: Locked, m: P): string | undefined {
  const V = (k: string, v: number) => value(locked, k, v);
  if (COPIES.includes(tool)) {
    const list = moves(model, tool, ids, locked);
    const old = ids.map((i) => model.entity(i)!);
    for (const move of list) for (const e of old) copy(model, e, move.f, move.scale);
    if (tool === "transform" && list.length) for (const e of old) model.remove(e.id);
  } else if (tool === "offset" && target?.e !== undefined) {
    const e = model.entity(target.e)!, d = V("d", 5);
    if (e.t === "circle" || e.t === "arc") {
      const c = model.at(e.c), r = model.radius(e), next = r + (dist(c, m) > r ? d : -d);
      if (!(next > 0)) return "The offset is larger than the radius.";
      if (e.t === "circle") model.add({ t: "circle", c: model.point(c), r: next, cons: e.cons });
      else {
        const [a, b] = [e.a, e.b].map((i) => model.point(polar(c, next, angle(c, model.at(i)))));
        model.add({ t: "arc", c: model.point(c), a, b, cons: e.cons });
      }
    } else {
      const path = offsetPath(model, e.id, d, m);
      if (!path) return "Offset works on lines, circles and arcs.";
      const made = (path.closed ? path.points : path.points).map((p) => model.point(p));
      made.forEach((p, i) => (i < made.length - 1 || path.closed) && model.add({ t: "line", a: p, b: made[(i + 1) % made.length], cons: e.cons }));
    }
  } else if ((tool === "fillet" || tool === "chamfer") && target?.pt !== undefined) {
    const v = V(tool === "fillet" ? "r" : "d", 5), g = rounded(model, target.pt, v, tool === "fillet");
    if (!g) return "Too large for this corner.";
    const ends = g.points.map((p) => model.point(p));
    g.lines.forEach((l, i) => (l[l.a === target.pt ? "a" : "b"] = ends[i]));
    // The lines are shorter now, so their old lengths no longer hold.
    model.dimensions = model.dimensions.filter((d) => !g.lines.some((l) => l.id === d.e || l.id === d.f) && d.a !== target.pt && d.b !== target.pt);
    model.points.delete(target.pt);
    if (g.arc) {
      const arc = model.add({ t: "arc", c: model.point(g.arc.c), a: ends[g.arc.swapped ? 1 : 0], b: ends[g.arc.swapped ? 0 : 1] });
      const c = g.arc.c;
      model.dimensions.push({ id: model.id(), t: "rad", e: arc.id, v, at: polar(c, v + 6, angle(c, model.at(ends[0]))) });
    } else model.add({ t: "line", a: ends[0], b: ends[1] });
  } else if (tool === "extend" && target?.e !== undefined) {
    const e = model.line(target.e)!, end = e[target.end!], other = e[target.end === "a" ? "b" : "a"];
    const next = polar(model.at(end), V("l", 10), angle(model.at(other), model.at(end)));
    model.dimensions = model.dimensions.filter((d) => d.e !== e.id);
    model.place(end, next);
  } else if (tool === "split" && target?.e !== undefined) {
    const e = model.line(target.e)!, v = V("p", target.at!), a = model.at(e.a), b = model.at(e.b);
    if (!(v > 0 && v < dist(a, b))) return "Pick a place inside the line.";
    const mid = model.point(polar(a, v, angle(a, b))), end = e.b;
    model.dimensions = model.dimensions.filter((d) => d.e !== e.id);
    e.b = mid;
    const rest = model.add({ t: "line", a: mid, b: end, cons: e.cons });
    for (const c of model.constraints.filter((c) => c.e === e.id && (c.t === "horiz" || c.t === "vert"))) model.constraints.push({ t: c.t, e: rest.id });
  } else return "Nothing to change yet.";
  model.solve();
}

/** What the change would give, drawn on a throwaway copy. */
export function preview(model: Model, tool: string, target: Target | undefined, ids: number[], locked: Locked, m: P, make: () => Model): P[][] {
  if (!target && !(COPIES.includes(tool) && ids.length)) return [];
  const trial = make();
  const old = new Set(trial.entities.map((e) => `${e.id}:${JSON.stringify(trial.samples(e))}`));
  if (apply(trial, tool, target && { ...target }, ids, locked, m)) return [];
  return trial.entities.filter((e) => !old.has(`${e.id}:${JSON.stringify(trial.samples(e))}`)).map((e) => trial.samples(e));
}
