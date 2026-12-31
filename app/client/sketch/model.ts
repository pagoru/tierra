/** Sketch geometry for drawing: what is on screen while a sketch is edited. The core builds the solids. */
import type { Constraint, Dimension, Entity, Sketch, SketchPoint } from "../api";
import type { DistributiveEntity } from "./types";

export type P = [number, number];
export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const angle = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);
export const turn = (a: number) => ((a % TAU) + TAU) % TAU;
export const polar = (a: P, length: number, th: number): P => [a[0] + length * Math.cos(th), a[1] + length * Math.sin(th)];
export const degrees = (a: P, b: P) => turn(angle(a, b)) / RAD;
export const round = (v: number, step = 100) => Math.round(v * step) / step;
export const rotated = (p: P, c: P, a: number): P => [
  c[0] + (p[0] - c[0]) * Math.cos(a) - (p[1] - c[1]) * Math.sin(a),
  c[1] + (p[0] - c[0]) * Math.sin(a) + (p[1] - c[1]) * Math.cos(a),
];
/** Which side of the line a-b the point is on. */
export const side = (a: P, b: P, m: P) => Math.sign((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) || 1;
/** How far m is from the line through a and b. */
export const offLine = (a: P, b: P, m: P) => Math.abs((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) / (dist(a, b) || 1);

export function onSegment(a: P, b: P, m: P): P {
  const t = Math.max(0, Math.min(1, ((m[0] - a[0]) * (b[0] - a[0]) + (m[1] - a[1]) * (b[1] - a[1])) / (dist(a, b) ** 2 || 1)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function crossing(a: P, b: P, c: P, d: P): P | undefined {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [a[0] + r[0] * t, a[1] + r[1] * t];
}

/** The circle through three points. */
export function through(a: P, b: P, c: P): { c: P; r: number } | undefined {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-6) return;
  const s = (p: P) => p[0] * p[0] + p[1] * p[1];
  const x = (s(a) * (b[1] - c[1]) + s(b) * (c[1] - a[1]) + s(c) * (a[1] - b[1])) / d;
  const y = (s(a) * (c[0] - b[0]) + s(b) * (a[0] - c[0]) + s(c) * (b[0] - a[0])) / d;
  return { c: [x, y], r: dist([x, y], a) };
}

const range = (n: number, f: (t: number) => P) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
export const arcPoints = (c: P, r: number, from: number, sweep: number) => range(64, (t) => polar(c, r, from + sweep * t));
type Oval = { c: P; rx: number; ry: number; rot: number };
/** The point of an ellipse at the angle th of its parameter. */
export const onEllipse = ({ c, rx, ry, rot }: Oval, th: number): P => rotated([c[0] + rx * Math.cos(th), c[1] + ry * Math.sin(th)], c, rot);
/** And back: the parameter of the place of the ellipse toward p. */
export const ellipseAngle = ({ c, rx, ry, rot }: Oval, p: P) => {
  const q = rotated(p, c, -rot);
  return Math.atan2((q[1] - c[1]) / ry, (q[0] - c[0]) / rx);
};
/** Where an elliptical arc starts in its parameter, and how far it goes. Without ends, all the way round. */
export const ellipseSpan = (oval: Oval, a?: P, b?: P) => {
  const from = a ? ellipseAngle(oval, a) : 0;
  return { from, sweep: (b && turn(ellipseAngle(oval, b) - from)) || TAU };
};
export const ellipsePoints = (c: P, rx: number, ry: number, rot: number, a?: P, b?: P) => {
  const oval = { c, rx, ry, rot }, { from, sweep } = ellipseSpan(oval, a, b);
  return range(64, (t) => onEllipse(oval, from + sweep * t));
};
export const bezierPoints = (poles: P[]) =>
  range(48, (t) => {
    let l = poles;
    while (l.length > 1) l = l.slice(1).map((b, i): P => [l[i][0] + (b[0] - l[i][0]) * t, l[i][1] + (b[1] - l[i][1]) * t]);
    return l[0];
  });
/** The same curve that the core builds (src/sketch.rs). */
export const splinePoints = (q: P[]) =>
  q.slice(1).flatMap((d, i) => {
    const a = q[Math.max(0, i - 1)], b = q[i], f = q[i + 2] ?? d;
    return bezierPoints([b, [b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6], [d[0] - (f[0] - b[0]) / 6, d[1] - (f[1] - b[1]) / 6], d]);
  });

/** The sketch being edited: points by id, for quick look-up and change. */
export class Model {
  points = new Map<number, SketchPoint>();
  entities: Entity[];
  constraints: Constraint[];
  dimensions: Dimension[];
  private last: number;

  constructor(sketch: Pick<Sketch, "points" | "entities" | "constraints" | "dimensions">) {
    for (const p of sketch.points) this.points.set(p.id, { ...p });
    this.entities = structuredClone(sketch.entities);
    this.constraints = structuredClone(sketch.constraints);
    this.dimensions = structuredClone(sketch.dimensions);
    this.last = Math.max(0, ...sketch.points.map((p) => p.id), ...sketch.entities.map((e) => e.id), ...sketch.dimensions.map((d) => d.id));
  }

  data() {
    const points = [...this.points.values()].map((p) => ({ id: p.id, x: round(p.x, 1e6), y: round(p.y, 1e6), ...(p.fixed ? { fixed: true } : {}) }));
    return structuredClone({ points, entities: this.entities, constraints: this.constraints, dimensions: this.dimensions });
  }

  restore(data: ReturnType<Model["data"]>) {
    const next = new Model(data);
    Object.assign(this, { points: next.points, entities: next.entities, constraints: next.constraints, dimensions: next.dimensions });
  }

  id() {
    return ++this.last;
  }

  point(p: P, fixed = false) {
    const id = this.id();
    this.points.set(id, { id, x: p[0], y: p[1], ...(fixed ? { fixed } : {}) });
    return id;
  }

  at(id: number): P {
    const p = this.points.get(id)!;
    return [p.x, p.y];
  }

  place(id: number, p: P) {
    const point = this.points.get(id)!;
    [point.x, point.y] = p;
  }

  entity(id: number) {
    return this.entities.find((e) => e.id === id);
  }

  line(id: number) {
    const e = this.entity(id);
    return e?.t === "line" ? e : undefined;
  }

  add(e: DistributiveEntity) {
    const made = { ...e, id: this.id() } as Entity;
    this.entities.push(made);
    return made;
  }

  radius(e: Entity & { t: "circle" | "arc" }) {
    return e.t === "circle" ? e.r : dist(this.at(e.c), this.at(e.a));
  }

  linesAt(point: number) {
    return this.entities.flatMap((e) => (e.t === "line" && (e.a === point || e.b === point) ? [e] : []));
  }

  remove(id: number) {
    this.entities = this.entities.filter((e) => e.id !== id);
    this.constraints = this.constraints.filter((c) => c.e !== id && c.f !== id);
    this.dimensions = this.dimensions.filter((d) => d.e !== id && d.f !== id);
    this.sweep();
  }

  removePoint(id: number) {
    for (const e of this.entities.filter((e) => pointsOf(e).includes(id))) this.remove(e.id);
    this.points.delete(id);
    this.sweep();
  }

  /** Points that nothing uses go, with their dimensions. */
  sweep() {
    const used = new Set(this.entities.flatMap(pointsOf));
    for (const id of this.points.keys()) if (!used.has(id)) this.points.delete(id);
    const there = (id?: number) => id === undefined || this.points.has(id);
    this.dimensions = this.dimensions.filter((d) => there(d.a) && there(d.b));
  }

  /** Makes `from` and `to` one point. */
  join(from: number, to: number) {
    const swap = (i: number) => (i === from ? to : i);
    for (const e of this.entities) {
      if (e.t === "line" || e.t === "arc") [e.a, e.b] = [swap(e.a), swap(e.b)];
      if (e.t === "ellipse" && e.a !== undefined) [e.a, e.b] = [swap(e.a), swap(e.b!)];
      if (e.t === "circle" || e.t === "arc" || e.t === "ellipse" || e.t === "point") e.c = swap(e.c);
      if (e.t === "bezier" || e.t === "spline") e.ids = e.ids.map(swap);
    }
    this.entities = this.entities.filter((e) => !((e.t === "line" || e.t === "arc") && e.a === e.b));
    this.dimensions = this.dimensions.filter((d) => d.a !== from && d.b !== from);
    this.sweep();
  }

  /** Sampled points of any curve. */
  samples(e: Entity): P[] {
    switch (e.t) {
      case "line": return [this.at(e.a), this.at(e.b)];
      case "circle": return arcPoints(this.at(e.c), e.r, 0, TAU);
      case "arc": {
        const c = this.at(e.c), from = angle(c, this.at(e.a));
        return arcPoints(c, this.radius(e), from, turn(angle(c, this.at(e.b)) - from) || TAU);
      }
      case "ellipse": return ellipsePoints(this.at(e.c), e.rx, e.ry, e.rot, ...(e.a === undefined ? [] : [this.at(e.a), this.at(e.b!)]));
      case "bezier": return bezierPoints(e.ids.map((i) => this.at(i)));
      case "spline": return splinePoints(e.ids.map((i) => this.at(i)));
      case "point": return [];
    }
  }

  /** Moves points until the constraints and dimensions hold, or as close as they can. */
  solve() {
    const P_ = (id: number) => this.points.get(id)!;
    const move = (id: number, x: number, y: number, k = 1) => {
      const p = P_(id);
      if (p.fixed) return;
      p.x += (x - p.x) * k;
      p.y += (y - p.y) * k;
    };
    const length = (a: number, b: number, L: number) => {
      const A = P_(a), B = P_(b), d = dist(this.at(a), this.at(b)) || 1;
      const ex = ((B.x - A.x) / d) * (d - L), ey = ((B.y - A.y) / d) * (d - L);
      const wa = A.fixed ? 0 : B.fixed ? 1 : 0.5, wb = B.fixed ? 0 : 1 - wa;
      A.x += ex * wa;
      A.y += ey * wa;
      B.x -= ex * wb;
      B.y -= ey * wb;
    };
    const aim = (e: { a: number; b: number }, th: number) => {
      const A = this.at(e.a), B = this.at(e.b), half = dist(A, B) / 2;
      const mid: P = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      move(e.a, ...polar(mid, -half, th), 0.5);
      move(e.b, ...polar(mid, half, th), 0.5);
    };
    for (let n = 0; n < 300; n++) {
      for (const c of this.constraints) {
        const e = this.line(c.e), f = c.f === undefined ? undefined : this.line(c.f);
        if (!e) continue;
        const A = P_(e.a), B = P_(e.b);
        if (c.t === "horiz") {
          const y = A.fixed ? A.y : B.fixed ? B.y : (A.y + B.y) / 2;
          move(e.a, A.x, y);
          move(e.b, B.x, y);
        } else if (c.t === "vert") {
          const x = A.fixed ? A.x : B.fixed ? B.x : (A.x + B.x) / 2;
          move(e.a, x, A.y);
          move(e.b, x, B.y);
        } else if (f && c.t === "equal") {
          length(f.a, f.b, dist(this.at(e.a), this.at(e.b)));
        } else if (f) {
          let want = angle(this.at(e.a), this.at(e.b)) + (c.t === "perp" ? Math.PI / 2 : 0);
          if (Math.cos(want - angle(this.at(f.a), this.at(f.b))) < 0) want += Math.PI;
          aim(f, want);
        }
      }
      for (const d of this.dimensions) {
        const e = d.e === undefined ? undefined : this.entity(d.e);
        if (d.t === "pp") length(d.a!, d.b!, d.v);
        else if (d.t === "len" && e?.t === "line") length(e.a, e.b, d.v);
        else if ((d.t === "dia" || d.t === "rad") && (e?.t === "circle" || e?.t === "arc")) {
          const r = d.t === "dia" ? d.v / 2 : d.v;
          if (e.t === "circle") e.r = r;
          else {
            length(e.c, e.a, r);
            length(e.c, e.b, r);
          }
        } else if (d.t === "angle" && e?.t === "line") {
          const f = this.line(d.f!);
          if (!f) continue;
          const a = angle(this.at(e.a), this.at(e.b));
          const s = Math.sin(angle(this.at(f.a), this.at(f.b)) - a) < 0 ? -1 : 1;
          aim(f, a + s * d.v * RAD);
        }
      }
      // Both ends of an arc stay on its circle.
      for (const e of this.entities) if (e.t === "arc") length(e.c, e.b, this.radius(e));
      // And those of an elliptical arc on its ellipse.
      for (const e of this.entities) {
        if (e.t !== "ellipse" || e.a === undefined) continue;
        const oval = { ...e, c: this.at(e.c) };
        for (const i of [e.a, e.b!]) move(i, ...onEllipse(oval, ellipseAngle(oval, this.at(i))));
      }
    }
  }
}

export const pointsOf = (e: Entity): number[] =>
  e.t === "line" ? [e.a, e.b] : e.t === "arc" ? [e.c, e.a, e.b] : e.t === "ellipse" && e.a !== undefined ? [e.c, e.a, e.b!] : "ids" in e ? e.ids : [e.c];

export type V3 = [number, number, number];
/** Where a sketch lies: u goes along x and v along y. */
export type Space = { o: V3; x: V3; y: V3; n: V3 };

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** `at` is where the part of the face stands, for a sketch drawn on one. */
export function spaceOf(sketch: Pick<Sketch, "plane" | "on">, at: V3 = [0, 0, 0]): Space {
  const [x, n]: [V3, V3] = sketch.on ? [sketch.on.x, sketch.on.normal] : sketch.plane === "top" ? [[1, 0, 0], [0, 0, 1]] : sketch.plane === "front" ? [[1, 0, 0], [0, -1, 0]] : [[0, 1, 0], [1, 0, 0]];
  return { o: sketch.on ? add(sketch.on.origin, at) : [0, 0, 0], x, y: cross(n, x), n };
}

/** A point of a sketch in the space of the 3D view. */
export const inSpace = (s: Space, [u, v]: P): V3 => add(add(s.o, s.x, u), s.y, v);
/** And back: u, v and how far off the plane. */
export const inPlane = (s: Space, p: V3): V3 => {
  const d = add(p, s.o, -1);
  return [dot(d, s.x), dot(d, s.y), dot(d, s.n)];
};

/** The frame of a new sketch on a face: up stays up where it can. */
export function faceSpace(normal: V3, offset: number): { x: V3; origin: V3 } {
  const origin = normal.map((n) => round(n * offset, 1e6)) as V3;
  if (Math.abs(normal[2]) > 0.999) return { origin, x: [Math.sign(normal[2]), 0, 0] };
  const v = add([0, 0, 1], normal, -normal[2]);
  const l = Math.hypot(...v);
  return { origin, x: cross(v.map((c) => c / l) as V3, normal) };
}

/** The curves of a saved sketch as lines in space, a pair of points for each piece. */
export function wires(sketch: Sketch, space: Space) {
  const model = new Model(sketch);
  return model.entities.flatMap((e) => {
    const s = model.samples(e);
    return s.slice(1).flatMap((p, i) => [inSpace(space, s[i]), inSpace(space, p)]);
  });
}

