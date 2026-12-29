/** Where the pointer lands: on geometry that is there, or on the grid. */
import { keys } from "../keys";
import { crossing, dist, onSegment, round, type Model, type P } from "./model";

export const SNAPS = [
  ["vertex", "Vertex"],
  ["mid", "Midpoint"],
  ["center", "Center"],
  ["inter", "Intersection"],
  ["curve", "On curve"],
  ["grid", "Grid"],
  ["hv", "Auto horizontal / vertical"],
  ["move", keys("Always snap while moving (or hold Ctrl)")],
] as const;
export type SnapKind = (typeof SNAPS)[number][0];
export type Snaps = Record<SnapKind, boolean>;
export const DEFAULT_SNAPS: Snaps = { vertex: true, mid: true, center: true, inter: true, curve: false, grid: true, hv: true, move: false };

export type Snapped = { p: P; kind: "vertex" | "center" | "origin" | "mid" | "inter" | "curve" | "grid" | "free"; id?: number; rank: number; label?: string };

/** What shows under the sketch, in its own u and v: parts and other sketches, to snap to. */
export type Under = {
  points: { p: P; kind: "vertex" | "mid" | "center"; of: string }[];
  /** `off` is not on the plane of the sketch. */
  lines: { a: P; b: P; of: string; off: boolean }[];
};
const NAMES = { vertex: "Corner", mid: "Midpoint", center: "Center" };

/** `skip` holds points that are being moved. `reach` is in mm. */
export function snap(model: Model, on: Snaps, m: P, reach: number, skip = new Set<number>(), cell = 1, under?: Under): Snapped {
  const found: (Snapped & { d: number })[] = [];
  const add = (kind: Snapped["kind"], p: P, rank: number, id?: number) => {
    const d = dist(p, m);
    if (d < reach) found.push({ p, kind, rank, id, d });
  };
  const centers = new Set(model.entities.flatMap((e) => (e.t === "circle" || e.t === "arc" || e.t === "ellipse" ? [e.c] : [])));
  for (const id of model.points.keys()) {
    const kind = centers.has(id) ? "center" : "vertex";
    if (!skip.has(id) && on[kind]) add(kind, model.at(id), 0, id);
  }
  if (on.vertex) add("origin", [0, 0], 1);
  const segments: { a: P; b: P; of: number }[] = [];
  for (const e of model.entities) {
    if (e.t === "point" || (skip.size && Object.values(e).flat().some((v) => skip.has(v as number)))) continue;
    const s = model.samples(e);
    if (e.t === "line" && on.mid) add("mid", [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2], 2);
    for (let i = 1; i < s.length; i++) {
      const q = onSegment(s[i - 1], s[i], m);
      if (dist(q, m) >= reach) continue;
      segments.push({ a: s[i - 1], b: s[i], of: e.id });
      if (on.curve) add("curve", q, 4);
    }
  }
  for (const u of under?.points ?? []) {
    const d = dist(u.p, m);
    if (on[u.kind] && d < reach) found.push({ p: u.p, kind: u.kind, rank: u.kind === "mid" ? 3 : 1.5, label: `${NAMES[u.kind]} of ${u.of}`, d });
  }
  for (const l of under?.lines ?? []) {
    const q = onSegment(l.a, l.b, m), d = dist(q, m);
    if (d < reach) found.push({ p: q, kind: "curve", rank: 5, label: `Edge of ${l.of}`, d });
  }
  if (on.inter) {
    segments.forEach((s, i) =>
      segments.slice(i + 1).forEach((t) => {
        const x = s.of !== t.of && crossing(s.a, s.b, t.a, t.b);
        if (x) add("inter", x, 1);
      }),
    );
  }
  found.sort((a, b) => a.rank - b.rank || a.d - b.d);
  return found[0] ?? free(m, on.grid ? cell : 0);
}

/** The pointer on nothing: on the grid of `cell` mm, or where it is. */
export const free = (m: P, cell = 0): Snapped => {
  const on = (n: number) => (cell ? round(Math.round(n / cell) * cell, 1e4) : round(n));
  return { p: [on(m[0]), on(m[1])], kind: cell ? "grid" : "free", rank: 9 };
};
