/** What an extrude is made from: regions of sketches, whole sketches and flat faces of parts. */
import * as THREE from "three";
import type { Document, FaceRef, Point, Profile, Sketch, View } from "../api";
import { inPlane, inSpace, Model, spaceOf, wires, type P, type V3 } from "../sketch/model";
import type { Under } from "../sketch/snap";

export type Pick = { kind: "sketch"; sketch: string } | { kind: "region"; sketch: string; at: P } | { kind: "face"; ref: FaceRef };

const inside = (p: P, loop: P[]) =>
  loop.reduce((odd, a, i) => {
    const b = loop[(i + 1) % loop.length];
    return a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !odd : odd;
  }, false);
const area = (loop: P[]) => Math.abs(loop.reduce((sum, a, i) => sum + a[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * a[1], 0)) / 2;

export type SketchRegion = { sketch: string; key: string; outer: P[]; holes: P[][]; hint: P };

/** Each outline, without the outlines right inside it. */
export function regionsOf(sketch: Sketch): SketchRegion[] {
  const loops = new Model(sketch).outlines().map((l) => ({ l, size: area(l) }));
  const around = loops.map(({ l, size }, i) =>
    loops.reduce((best, o, k) => (k !== i && o.size > size && inside(l[0], o.l) && (best < 0 || o.size < loops[best].size) ? k : best), -1),
  );
  return loops.map(({ l }, i) => {
    const holes = loops.filter((_, k) => around[k] === i).map((o) => o.l);
    const all = [l, ...holes].flat();
    // The middle of the largest triangle is inside the region, whatever its shape.
    const vectors = (loop: P[]) => loop.map((p) => new THREE.Vector2(...p));
    const triangles = THREE.ShapeUtils.triangulateShape(vectors(l), holes.map(vectors));
    let hint: P = l[0], most = -1;
    for (const t of triangles) {
      const [a, b, c] = t.map((n) => all[n]);
      const size = area([a, b, c]);
      if (size > most) [most, hint] = [size, [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]];
    }
    return { sketch: sketch.id, key: `${sketch.id}:${i}`, outer: l, holes, hint };
  });
}

export const holds = (r: SketchRegion, p: P) => inside(p, r.outer) && !r.holes.some((h) => inside(p, h));

export function profiles(picks: Pick[]): Profile[] {
  const out: Profile[] = [];
  for (const pick of picks) {
    if (pick.kind === "face") out.push({ kind: "face", face: pick.ref });
    else if (pick.kind === "sketch") out.push({ kind: "sketch", sketch: pick.sketch, regions: [] });
    else {
      const there = out.find((p) => p.kind === "sketch" && p.sketch === pick.sketch);
      if (there?.kind === "sketch") there.regions!.push(pick.at);
      else out.push({ kind: "sketch", sketch: pick.sketch, regions: [pick.at] });
    }
  }
  return out;
}

/** Where the part of `id` stands. */
export const standing = (views: View[], id?: string): V3 => views.find((v) => v.id === id)?.at ?? [0, 0, 0];
export const sketchSpace = (sketch: Sketch, views: View[]) => spaceOf(sketch, standing(views, sketch.on?.part));

/** The middle of what is picked and the way it is pulled, for the arrow of the depth. */
export function anchor(pick: Pick, sketches: Sketch[], views: View[]): { at: Point; way: Point } | undefined {
  if (pick.kind === "face") {
    const at = standing(views, pick.ref.part);
    return { at: pick.ref.at.map((v, i) => v + at[i]) as Point, way: pick.ref.normal };
  }
  const sketch = sketches.find((s) => s.id === pick.sketch);
  const p = sketch && (pick.kind === "region" ? pick.at : regionsOf(sketch)[0]?.hint);
  if (!sketch || !p) return undefined;
  const space = sketchSpace(sketch, views);
  return { at: inSpace(space, p), way: space.n };
}

/** The parts and the other sketches as they show under `sketch`. */
export function underOf(sketch: Sketch, document: Document, views: View[], hidden: Set<string>): Under {
  const space = sketchSpace(sketch, views);
  const under: Under = { points: [], lines: [] };
  const off = (...ps: V3[]) => ps.some((p) => Math.abs(p[2]) > 1e-3);
  const flat = (p: V3): P => [p[0], p[1]];
  const line = (a: V3, b: V3, of: string) => under.lines.push({ a: flat(a), b: flat(b), of, off: off(a, b) });
  const point = (p: V3, kind: "vertex" | "mid" | "center", of: string) => under.points.push({ p: flat(p), kind, of });
  for (const view of views) {
    const part = document.parts.find((p) => p.id === view.id);
    if (!part || !view.mesh || hidden.has(view.id)) continue;
    const { lines, edges } = view.mesh;
    const at = (i: number) => inPlane(space, [0, 1, 2].map((k) => lines[i * 3 + k] + view.at[k]) as V3);
    let first = 0;
    for (const edge of edges) {
      const end = first + edge.count * 2;
      for (let i = first; i < end; i += 2) line(at(i), at(i + 1), part.name);
      if (edge.count) {
        const a = at(first), b = at(end - 1);
        const closed = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3;
        if (!closed) [a, b].forEach((p) => point(p, "vertex", part.name));
        if (edge.kind === 0) point([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], "mid", part.name);
        if (edge.kind === 1) point(inPlane(space, edge.center.map((v, k) => v + view.at[k]) as V3), "center", part.name);
      }
      first = end;
    }
  }
  for (const other of document.sketches ?? []) {
    if (other.id === sketch.id || hidden.has(other.id)) continue;
    const its = sketchSpace(other, views), model = new Model(other);
    const pieces = wires(other, its).map((p) => inPlane(space, p));
    for (let i = 0; i + 1 < pieces.length; i += 2) line(pieces[i], pieces[i + 1], other.name);
    const centers = new Set(model.entities.flatMap((e) => (e.t === "circle" || e.t === "arc" || e.t === "ellipse" ? [e.c] : [])));
    for (const id of model.points.keys()) point(inPlane(space, inSpace(its, model.at(id))), centers.has(id) ? "center" : "vertex", other.name);
    for (const e of model.entities) {
      if (e.t !== "line") continue;
      const [a, b] = [model.at(e.a), model.at(e.b)];
      point(inPlane(space, inSpace(its, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])), "mid", other.name);
    }
  }
  return under;
}
