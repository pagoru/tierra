/** Placing new geometry: what each tool asks for, step by step, and what it makes. */
import type { DistributiveEntity } from "./types";
import { angle, degrees, dist, offLine, polar, RAD, round, side, through, turn, type Model, type P } from "./model";
import type { Snapped, Snaps } from "./snap";

export type Field = { k: string; label: string; v: number; unit: string };
export type Locked = Record<string, string>;
export type Placed = { tool: string; clicks: Snapped[]; typed: Locked };

/** Clicks each tool needs. Splines and Bezier curves end with Enter or a double click. */
export const CLICKS: Record<string, number> = {
  line: 2, mid: 2, rect: 2, crect: 2, arect: 3, circle: 2, circle3: 3, ellipse: 3, arc3: 3, carc: 3, tarc: 2, poly: 2, poly2: 2, slot: 3, point: 1, spline: 99, bez: 99,
};

/** A typed number or a simple sum, such as 40/2. Read here: the window does not run text as code. */
export function typed(text: string): number {
  const parts = text.replace(/,/g, ".").match(/\d*\.?\d+\.?|[-+*/()]|\S/g) ?? [];
  let i = 0;
  const single = (): number => {
    const t = parts[i++];
    if (t === "-") return -single();
    if (t !== "(") return Number(t);
    const v = sum();
    return parts[i++] === ")" ? v : NaN;
  };
  const product = () => {
    let v = single();
    while (parts[i] === "*" || parts[i] === "/") v = parts[i++] === "*" ? v * single() : v / single();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (parts[i] === "+" || parts[i] === "-") v = parts[i++] === "+" ? v + product() : v - product();
    return v;
  };
  const v = parts.length && parts.length < 100 ? sum() : NaN;
  return i === parts.length && Number.isFinite(v) ? v : NaN;
}

/** The direction of the line that ends at the point. */
export function tangentAt(model: Model, id: number) {
  const e = model.linesAt(id)[0];
  return !e ? 0 : e.b === id ? angle(model.at(e.a), model.at(e.b)) : angle(model.at(e.b), model.at(e.a));
}

export function tangentArc(a: P, th: number, r: number, sweep: number, left: boolean) {
  const k = left ? 1 : -1;
  const c: P = [a[0] - Math.sin(th) * r * k, a[1] + Math.cos(th) * r * k];
  const end = polar(c, r, angle(c, a) + k * sweep * RAD);
  return { c, r, end, from: left ? a : end, to: left ? end : a };
}

function tangentFrom(a: P, th: number, m: P) {
  const left = side(a, polar(a, 1, th), m) > 0;
  const h = (m[0] - a[0]) * -Math.sin(th) + (m[1] - a[1]) * Math.cos(th);
  const r = h ? Math.abs(dist(a, m) ** 2 / (2 * h)) : 1e4;
  const c: P = [a[0] - Math.sin(th) * r * (left ? 1 : -1), a[1] + Math.cos(th) * r * (left ? 1 : -1)];
  return { left, r, sweep: turn((left ? 1 : -1) * (angle(c, m) - angle(c, a))) / RAD };
}

/** The fields of the current step, and the point that they and the pointer give. */
export function step(model: Model, tool: string, clicks: Snapped[], locked: Locked, m: P): { fields: Field[]; point: P } | undefined {
  if (!CLICKS[tool]) return;
  const fields: Field[] = [];
  const F = (k: string, label: string, v: number, unit = "mm") => {
    const set = k in locked && !Number.isNaN(typed(locked[k])) ? typed(locked[k]) : v;
    fields.push({ k, label, v: round(set), unit });
    return set;
  };
  const p = clicks.map((c) => c.p), a = p[0], n = p.length;
  let q = m;
  if (!n) q = [F("x", "X", m[0]), F("y", "Y", m[1])];
  else if (tool === "rect" || tool === "crect") {
    const k = tool === "crect" ? 2 : 1;
    const w = F("w", "Width", Math.abs(m[0] - a[0]) * k), h = F("h", "Height", Math.abs(m[1] - a[1]) * k);
    q = [a[0] + ((m[0] < a[0] ? -1 : 1) * w) / k, a[1] + ((m[1] < a[1] ? -1 : 1) * h) / k];
  } else if (tool === "circle") q = polar(a, F("d", "Diameter", dist(a, m) * 2) / 2, angle(a, m));
  else if (tool === "poly" || tool === "poly2") {
    const d = F("d", "Diameter", dist(a, m) * 2), th = F("a", "Angle", degrees(a, m), "°");
    F("n", "Sides", 6, "");
    q = polar(a, d / 2, th * RAD);
  } else if (tool === "arect" && n === 2) {
    const s = side(a, p[1], m);
    q = polar(p[1], F("h", "Height", offLine(a, p[1], m)) * s, angle(a, p[1]) + Math.PI / 2);
  } else if (tool === "circle3" && n === 2) {
    const b = p[1], fit = through(a, b, m), half = dist(a, b) / 2;
    const r = Math.max(half, F("d", "Diameter", (fit?.r ?? half) * 2) / 2), s = side(a, b, m), th = angle(a, b) + Math.PI / 2;
    const c = polar([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s * Math.sqrt(r * r - half * half), th);
    q = polar(c, s * r, th);
  } else if (tool === "arc3" && n === 2) {
    const b = p[1], fit = through(a, m, b), half = dist(a, b) / 2;
    const r = Math.max(half, F("r", "Radius", fit?.r ?? half)), s = side(a, b, m), th = angle(a, b) + Math.PI / 2;
    const big = fit && side(a, b, fit.c) === s;
    const c = polar([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], (big ? 1 : -1) * s * Math.sqrt(r * r - half * half), th);
    q = polar(c, s * r, th);
  } else if (tool === "carc" && n === 2) {
    const sweep = F("s", "Sweep", turn(angle(a, m) - angle(a, p[1])) / RAD, "°");
    q = polar(a, dist(a, p[1]), angle(a, p[1]) + sweep * RAD);
  } else if (tool === "tarc") {
    const th = tangentAt(model, clicks[0].id!), t = tangentFrom(a, th, m);
    q = tangentArc(a, th, F("r", "Radius", t.r), F("s", "Sweep", t.sweep, "°"), t.left).end;
  } else if (tool === "ellipse" && n === 2) {
    const rot = angle(a, p[1]);
    q = polar(a, F("b", "Radius B", Math.abs(dist(a, m) * Math.sin(angle(a, m) - rot))), rot + Math.PI / 2);
  } else if (tool === "slot" && n === 2) {
    const w = F("w", "Width", offLine(a, p[1], m) * 2);
    q = polar(p[1], w / 2, angle(a, p[1]) + Math.PI / 2);
  } else {
    const from = tool === "mid" ? a : p[n - 1], k = tool === "mid" ? 2 : 1;
    const length = F("l", tool === "ellipse" ? "Radius A" : "Length", dist(from, m) * k), th = F("a", "Angle", degrees(from, m), "°");
    q = polar(from, length / k, th * RAD);
  }
  return { fields, point: q };
}

/** An existing point if the click landed on one, or a new one. */
export const use = (model: Model, s: Snapped) => s.id ?? model.point(s.p, s.kind === "origin");

export function line(model: Model, snaps: Snaps | undefined, a: number, b: number) {
  if (a === b) return;
  const made = model.add({ t: "line", a, b });
  if (!snaps?.hv) return made;
  const A = model.points.get(a)!, B = model.points.get(b)!;
  const dx = Math.abs(A.x - B.x), dy = Math.abs(A.y - B.y);
  // A point that others use is not moved to make a line straight.
  const shared = model.entities.some((e) => e !== made && e.t === "line" && (e.a === b || e.b === b));
  if (dy < dx * 0.04 && (!shared || dy < 1e-6)) {
    B.y = A.y;
    model.constraints.push({ t: "horiz", e: made.id });
  } else if (dx < dy * 0.04 && (!shared || dx < 1e-6)) {
    B.x = A.x;
    model.constraints.push({ t: "vert", e: made.id });
  }
  return made;
}

export function alignedCorners([a, b, k]: P[]): P[] {
  const th = angle(a, b) + Math.PI / 2;
  const h = (k[0] - b[0]) * Math.cos(th) + (k[1] - b[1]) * Math.sin(th);
  return [a, b, polar(b, h, th), polar(a, h, th)];
}

/** Makes the geometry of a finished set of clicks. Typed sizes become dimensions. */
export function commit(model: Model, snaps: Snaps, cons: boolean, { tool, clicks, typed: set }: Placed, gap: number) {
  const p = clicks.map((c) => c.p);
  const before = model.entities.length;
  const add = (e: DistributiveEntity) => model.add({ ...e, cons });
  const loop = (ids: number[]) => ids.map((id, i) => line(model, undefined, id, ids[(i + 1) % ids.length])!);
  const boxed = (ids: number[]) => loop(ids).forEach((e, i) => model.constraints.push({ t: i % 2 ? "vert" : "horiz", e: e.id }));
  const value = (k: string) => (k in set ? typed(set[k]) : NaN);
  const dim = (t: "len" | "dia" | "rad", e: number, k: string, at: P) => {
    const v = value(k);
    if (v > 0) model.dimensions.push({ id: model.id(), t, e, v: round(v), at });
  };
  const middle = (a: P, b: P, x = 0, y = 0): P => [(a[0] + b[0]) / 2 + x, (a[1] + b[1]) / 2 + y];

  if (tool === "line") line(model, snaps, use(model, clicks[0]), use(model, clicks[1]));
  if (tool === "mid") line(model, snaps, model.point([2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]]), use(model, clicks[1]));
  if (tool === "rect" && p[0][0] !== p[1][0] && p[0][1] !== p[1][1]) {
    const a = use(model, clicks[0]), c = use(model, clicks[1]);
    boxed([a, model.point([p[1][0], p[0][1]]), c, model.point([p[0][0], p[1][1]])]);
  }
  if (tool === "crect") {
    const [m, k] = p, dx = Math.abs(k[0] - m[0]), dy = Math.abs(k[1] - m[1]);
    if (dx && dy) boxed([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => model.point([m[0] + i * dx, m[1] + j * dy])));
  }
  if (tool === "arect" && offLine(p[0], p[1], p[2]) > 1e-6) {
    const q = alignedCorners(p);
    const [a, b, c, d] = loop(q.map((v, i) => (i < 2 ? use(model, clicks[i]) : model.point(v))));
    model.constraints.push({ t: "perp", e: a.id, f: b.id }, { t: "par", e: a.id, f: c.id }, { t: "par", e: b.id, f: d.id });
  }
  if (tool === "circle" && dist(p[0], p[1]) > 1e-6) add({ t: "circle", c: use(model, clicks[0]), r: round(dist(p[0], p[1]), 1e4) });
  if (tool === "circle3") {
    const fit = through(p[0], p[1], p[2]);
    if (fit) add({ t: "circle", c: model.point(fit.c), r: fit.r });
  }
  if (tool === "ellipse" && dist(p[0], p[1]) > 1e-6 && offLine(p[0], p[1], p[2]) > 1e-6) {
    add({ t: "ellipse", c: use(model, clicks[0]), rx: dist(p[0], p[1]), ry: offLine(p[0], p[1], p[2]), rot: angle(p[0], p[1]) });
  }
  if (tool === "arc3") {
    const fit = through(p[0], p[2], p[1]);
    if (fit) {
      let [a, b] = [use(model, clicks[0]), use(model, clicks[1])];
      const from = angle(fit.c, p[0]);
      if (turn(angle(fit.c, p[2]) - from) > turn(angle(fit.c, p[1]) - from)) [a, b] = [b, a];
      add({ t: "arc", c: model.point(fit.c), a, b });
    }
  }
  if (tool === "carc" && dist(p[0], p[1]) > 1e-6) {
    const end = polar(p[0], dist(p[0], p[1]), angle(p[0], p[2]));
    add({ t: "arc", c: use(model, clicks[0]), a: use(model, clicks[1]), b: dist(end, p[1]) < 1e-6 ? use(model, clicks[1]) : model.point(end) });
  }
  if (tool === "tarc") {
    const start = clicks[0].id!, th = tangentAt(model, start), t = tangentFrom(p[0], th, p[1]);
    const arc = tangentArc(p[0], th, t.r, t.sweep, t.left);
    const end = model.point(arc.end);
    add({ t: "arc", c: model.point(arc.c), a: t.left ? start : end, b: t.left ? end : start });
  }
  if ((tool === "poly" || tool === "poly2") && dist(p[0], p[1]) > 1e-6) {
    const n = Math.min(100, Math.max(3, Math.round(value("n") || 6))), outer = tool === "poly2";
    const r = dist(p[0], p[1]) / (outer ? Math.cos(Math.PI / n) : 1), a0 = angle(p[0], p[1]) + (outer ? Math.PI / n : 0);
    const sides = loop(Array.from({ length: n }, (_, i) => model.point(polar(p[0], r, a0 + (i * 2 * Math.PI) / n))));
    for (const s of sides.slice(1)) model.constraints.push({ t: "equal", e: sides[0].id, f: s.id });
  }
  if (tool === "slot" && dist(p[0], p[1]) > 1e-6) {
    const [a, b] = p, th = angle(a, b) + Math.PI / 2, h = dist(b, p[2]);
    if (h > 1e-6) {
      const [A, B, C, D] = [polar(a, h, th), polar(b, h, th), polar(b, -h, th), polar(a, -h, th)].map((q) => model.point(q));
      line(model, undefined, A, B);
      line(model, undefined, D, C);
      add({ t: "arc", c: model.point(b), a: C, b: B });
      add({ t: "arc", c: model.point(a), a: A, b: D });
    }
  }
  if (tool === "point") add({ t: "point", c: use(model, clicks[0]) });
  if ((tool === "spline" || tool === "bez") && clicks.length > 1) add({ t: tool === "bez" ? "bezier" : "spline", ids: clicks.slice(0, 25).map((c) => use(model, c)) });

  const made = model.entities.slice(before);
  for (const e of made) if (cons) e.cons = true;
  const [first, second] = made;
  if (first?.t === "line") {
    const A = model.at(first.a), B = model.at(first.b);
    if (tool === "line" || tool === "mid" || tool === "arect") dim("len", first.id, "l", middle(A, B, 0, -gap));
    if (tool === "rect" || tool === "crect") {
      dim("len", first.id, "w", middle(A, B, 0, -gap));
      if (second?.t === "line") dim("len", second.id, "h", middle(model.at(second.a), model.at(second.b), gap, 0));
    }
    if (tool === "arect" && second?.t === "line") dim("len", second.id, "h", middle(model.at(second.a), model.at(second.b), gap, 0));
  }
  if (first?.t === "circle" && (tool === "circle" || tool === "circle3")) dim("dia", first.id, "d", polar(model.at(first.c), first.r + gap, Math.PI / 4));
  if (first?.t === "arc") dim("rad", first.id, "r", polar(model.at(first.c), model.radius(first) + gap, Math.PI / 4));
  model.solve();
}
