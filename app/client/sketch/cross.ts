/** Where curves cross: what Trim cuts to, and the regions that a sketch closes off. */
import type { Entity } from "../api";
import { angle, crossing, dist, ellipseSpan, onEllipse, onSegment, polar, rotated, TAU, turn, type Model, type P } from "./model";

/** How close two curves have to come to meet, in mm. */
const TOUCH = 1e-3;

export type Curve = {
  e: Entity;
  /** The point at t, from 0 to 1. */
  at: (t: number) => P;
  /** Where on the curve p is, if p is on it. */
  param: (p: P, reach?: number) => number | undefined;
  /** Points along it, to draw and to find crossings from. */
  steps: number[];
  /** Ends in itself. */
  closed: boolean;
  line?: [P, P];
  circle?: { c: P; r: number };
  oval?: { c: P; rx: number; ry: number; rot: number };
};

const even = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const poles = (q: P[], t: number) => {
  let l = q;
  while (l.length > 1) l = l.slice(1).map((b, i): P => [l[i][0] + (b[0] - l[i][0]) * t, l[i][1] + (b[1] - l[i][1]) * t]);
  return l[0];
};

/** The nearest t, by looking closer and closer around the best sample. */
function search(at: (t: number) => P, steps: number[], p: P, reach: number, round = false) {
  const best = steps.reduce((a, t) => (dist(at(t), p) < dist(at(a), p) ? t : a), 0);
  const step = 1 / (steps.length - 1);
  // `round` curves go on past their ends, so the place may be on the other side of the start.
  let lo = round ? best - step : Math.max(0, best - step), hi = round ? best + step : Math.min(1, best + step);
  for (let n = 0; n < 60; n++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (dist(at(a), p) < dist(at(b), p)) hi = b;
    else lo = a;
  }
  return dist(at(lo), p) <= reach ? (round ? (lo + 1) % 1 : lo) : undefined;
}

export function curve(model: Model, e: Entity): Curve | undefined {
  if (e.t === "point") return;
  if (e.t === "line") {
    const a = model.at(e.a), b = model.at(e.b), long = dist(a, b);
    if (long < TOUCH) return;
    return {
      e, closed: false, steps: [0, 1], line: [a, b],
      at: (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
      param: (p, reach = TOUCH) => (dist(onSegment(a, b, p), p) <= reach ? dist(a, onSegment(a, b, p)) / long : undefined),
    };
  }
  if (e.t === "circle" || e.t === "arc") {
    const c = model.at(e.c), r = model.radius(e);
    const from = e.t === "arc" ? angle(c, model.at(e.a)) : 0;
    const sweep = e.t === "arc" ? turn(angle(c, model.at(e.b)) - from) || TAU : TAU;
    const closed = sweep === TAU;
    return {
      e, closed, steps: even(Math.max(8, Math.ceil((64 * sweep) / TAU))), circle: { c, r },
      at: (t) => polar(c, r, from + sweep * t),
      param: (p, reach = TOUCH) => {
        if (Math.abs(dist(c, p) - r) > reach) return;
        const d = turn(angle(c, p) - from), slack = reach / r;
        if (closed) return d / TAU;
        if (d <= sweep + slack) return Math.min(1, d / sweep);
        if (d >= TAU - slack) return 0;
      },
    };
  }
  let at: (t: number) => P, steps: number[];
  if (e.t === "ellipse") {
    const oval = { c: model.at(e.c), rx: e.rx, ry: e.ry, rot: e.rot };
    const { from, sweep } = ellipseSpan(oval, ...(e.a === undefined ? [] : [model.at(e.a), model.at(e.b!)]));
    const at = (t: number) => onEllipse(oval, from + sweep * t);
    const steps = even(64), closed = e.a === undefined;
    return { e, at, steps, closed, oval, param: (p, reach = TOUCH) => search(at, steps, p, reach, closed) };
  } else if (e.t === "bezier") {
    const q = e.ids.map((i) => model.at(i));
    at = (t) => poles(q, t);
    steps = even(48);
  } else {
    const q = e.ids.map((i) => model.at(i)), n = q.length - 1;
    const parts = q.slice(1).map((d, i) => {
      const a = q[Math.max(0, i - 1)], b = q[i], f = q[i + 2] ?? d;
      return [b, [b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6] as P, [d[0] - (f[0] - b[0]) / 6, d[1] - (f[1] - b[1]) / 6] as P, d];
    });
    at = (t) => {
      const i = Math.min(n - 1, Math.floor(t * n));
      return poles(parts[i], t * n - i);
    };
    steps = even(32 * n);
  }
  return { e, at, steps, closed: dist(at(0), at(1)) < TOUCH, param: (p, reach = TOUCH) => search(at, steps, p, reach) };
}

export const curves = (model: Model) => model.entities.flatMap((e) => curve(model, e) ?? []);

/** The points where the straight line and the circle cross or touch. */
function lineCircle([a, b]: [P, P], { c, r }: { c: P; r: number }): P[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  const t = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / long ** 2;
  const foot: P = [a[0] + dx * t, a[1] + dy * t], off = dist(foot, c);
  if (off > r + TOUCH) return [];
  const half = Math.sqrt(Math.max(0, r * r - off * off)) / long;
  return [-half, half].map((h): P => [foot[0] + dx * h, foot[1] + dy * h]);
}

function circles({ c, r }: { c: P; r: number }, { c: d, r: s }: { c: P; r: number }): P[] {
  const long = dist(c, d);
  if (long < TOUCH || long > r + s + TOUCH || long < Math.abs(r - s) - TOUCH) return [];
  const x = (r * r - s * s + long * long) / (2 * long), h = Math.sqrt(Math.max(0, r * r - x * x));
  const u: P = [(d[0] - c[0]) / long, (d[1] - c[1]) / long];
  return [-h, h].map((k): P => [c[0] + u[0] * x - u[1] * k, c[1] + u[1] * x + u[0] * k]);
}

/** The same for an ellipse: squeezed into a circle of its first radius, and back. */
function lineEllipse(line: [P, P], { c, rx, ry, rot }: NonNullable<Curve["oval"]>): P[] {
  const squeeze = (p: P): P => {
    const q = rotated(p, c, -rot);
    return [q[0], c[1] + ((q[1] - c[1]) * rx) / ry];
  };
  return lineCircle([squeeze(line[0]), squeeze(line[1])], { c, r: rx }).map((p) => rotated([p[0], c[1] + ((p[1] - c[1]) * ry) / rx], c, rot));
}

/** Crossings of curves with no formula: found between samples, then sharpened by Newton's method. */
function sampled(f: Curve, g: Curve): P[] {
  const out: P[] = [];
  const fp = f.steps.map(f.at), gp = g.steps.map(g.at);
  for (let i = 1; i < fp.length; i++) {
    for (let j = 1; j < gp.length; j++) {
      const x = crossing(fp[i - 1], fp[i], gp[j - 1], gp[j]);
      if (!x) continue;
      let s = f.steps[i - 1] + ((f.steps[i] - f.steps[i - 1]) * dist(fp[i - 1], x)) / (dist(fp[i - 1], fp[i]) || 1);
      let t = g.steps[j - 1] + ((g.steps[j] - g.steps[j - 1]) * dist(gp[j - 1], x)) / (dist(gp[j - 1], gp[j]) || 1);
      for (let n = 0; n < 8; n++) {
        const a = f.at(s), b = g.at(t), h = 1e-6, a1 = f.at(s + h), b1 = g.at(t + h);
        const u = [(a1[0] - a[0]) / h, (a1[1] - a[1]) / h], v = [(b1[0] - b[0]) / h, (b1[1] - b[1]) / h];
        const den = u[1] * v[0] - u[0] * v[1];
        if (Math.abs(den) < 1e-12) break;
        const ex = b[0] - a[0], ey = b[1] - a[1];
        s = Math.max(0, Math.min(1, s + (ey * v[0] - ex * v[1]) / den));
        t = Math.max(0, Math.min(1, t + (u[0] * ey - u[1] * ex) / den));
      }
      out.push(f.at(s));
    }
  }
  return out;
}

/** Every point where the two curves cross or touch. */
export function meets(f: Curve, g: Curve): P[] {
  const found = f.line && g.line ? [crossing(...f.line, ...g.line)].filter((p) => p !== undefined)
    : f.line && g.circle ? lineCircle(f.line, g.circle)
    : g.line && f.circle ? lineCircle(g.line, f.circle)
    : f.circle && g.circle ? circles(f.circle, g.circle)
    : f.line && g.oval ? lineEllipse(f.line, g.oval)
    : g.line && f.oval ? lineEllipse(g.line, f.oval)
    : sampled(f, g);
  const ends = [f, g].flatMap((c) => (c.closed ? [] : [c.at(0), c.at(1)]));
  return [...found, ...ends].filter((p) => f.param(p) !== undefined && g.param(p) !== undefined);
}

/** `outer` goes counterclockwise and `holes` clockwise. */
export type Region = { outer: P[]; holes: P[][] };

export const signedArea = (loop: P[]) => loop.reduce((sum, a, i) => sum + a[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * a[1], 0) / 2;
export const inside = (p: P, loop: P[]) =>
  loop.reduce((odd, a, i) => {
    const b = loop[(i + 1) % loop.length];
    return a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !odd : odd;
  }, false);

let last: { key: string; found: Region[] } | undefined;

/** The areas that the curves close off, crossing or not. Loose ends are left out. */
export function regions(model: Model): Region[] {
  // Asked for on every draw: worked out again only when the drawing changes.
  const key = JSON.stringify([[...model.points.values()], model.entities]);
  if (last?.key !== key) last = { key, found: walk(model) };
  return last.found;
}

function walk(model: Model): Region[] {
  const all = curves(model).filter((c) => !c.e.cons);
  const nodes: P[] = [], links: Set<number>[] = [], grid = new Map<string, number[]>();
  const node = (p: P) => {
    const cell = (dx: number, dy: number) => `${Math.floor(p[0] / 0.01) + dx},${Math.floor(p[1] / 0.01) + dy}`;
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      const near = grid.get(cell(dx, dy))?.find((i) => dist(nodes[i], p) < 2 * TOUCH);
      if (near !== undefined) return near;
    }
    links.push(new Set());
    const i = nodes.push(p) - 1;
    grid.set(cell(0, 0), [...(grid.get(cell(0, 0)) ?? []), i]);
    return i;
  };
  // Each curve becomes a run of straight pieces, broken where it meets another.
  for (const f of all) {
    const cuts = all.filter((g) => g !== f).flatMap((g) => meets(f, g)).flatMap((p) => f.param(p) ?? []);
    const run = [...f.steps, ...cuts].sort((a, b) => a - b).map((t) => node(f.at(t)));
    for (let i = 1; i < run.length; i++) {
      if (run[i - 1] === run[i]) continue;
      links[run[i - 1]].add(run[i]);
      links[run[i]].add(run[i - 1]);
    }
  }
  // Walks every face, keeping to one side. A piece walked both ways bounds nothing: it goes, and again.
  for (;;) {
    const seen = new Set<string>(), loops: number[][] = [], bridges: [number, number][] = [];
    const next = (u: number, v: number) => {
      const back = angle(nodes[v], nodes[u]);
      let best = u, least = Infinity;
      for (const w of links[v]) {
        const d = turn(back - angle(nodes[v], nodes[w])) || TAU;
        if (d < least) [best, least] = [w, d];
      }
      return best;
    };
    links.forEach((to, i) => {
      for (const j of to) {
        if (seen.has(`${i},${j}`)) continue;
        const loop: number[] = [], mine = new Set<string>();
        let u = i, v = j;
        while (!seen.has(`${u},${v}`)) {
          seen.add(`${u},${v}`);
          mine.add(`${u},${v}`);
          if (mine.has(`${v},${u}`)) bridges.push([u, v]);
          loop.push(u);
          [u, v] = [v, next(u, v)];
        }
        loops.push(loop);
      }
    });
    if (bridges.length) {
      for (const [u, v] of bridges) {
        links[u].delete(v);
        links[v].delete(u);
      }
      continue;
    }
    // Which nodes hang together, to know what is a hole of what.
    const group: number[] = [];
    nodes.forEach((_, i) => {
      if (group[i] !== undefined) return;
      const open = [i];
      group[i] = i;
      while (open.length) for (const j of links[open.pop()!]) if (group[j] === undefined) {
        group[j] = i;
        open.push(j);
      }
    });
    const walked = loops.map((l) => {
      const points = l.map((i) => nodes[i]);
      return { points, size: signedArea(points), group: group[l[0]] };
    });
    const faces = walked.filter((l) => l.size > TOUCH).map((l) => ({ ...l, holes: [] as P[][] }));
    for (const rim of walked.filter((l) => l.size < -TOUCH)) {
      const host = faces
        .filter((f) => f.group !== rim.group && f.size > -rim.size && inside(rim.points[0], f.points))
        .sort((a, b) => a.size - b.size)[0];
      host?.holes.push(rim.points);
    }
    return faces.map((f) => ({ outer: f.points, holes: f.holes }));
  }
}
