/** A pattern, mirror, boolean, split, transform or delete being set up, after Onshape. */
import { useEffect, useState } from "react";
import { api, type Card, type Tag, type AxisRef, Combine, Command, Definition, Document, Feature, Layout, Mesh, Move, PlaneRef, Point, Reference, View } from "../api";
import { icons } from "../icons";
import { Choice, Field, Length } from "../ui";
import type { Free } from "./Triad";

export type ShapeTool = "linear" | "circular" | "curve" | "mirror" | "boolean" | "split" | "transform" | "delete" | "plane" | "mate" | "variable" | "derived" | "composite";
export type PlaneType = Exclude<Definition["kind"], "mate">;

export const SHAPE_NAMES: Record<ShapeTool, string> = {
  linear: "Linear pattern",
  circular: "Circular pattern",
  curve: "Curve pattern",
  mirror: "Mirror",
  boolean: "Boolean",
  split: "Split",
  transform: "Transform",
  delete: "Delete part",
  plane: "Plane",
  mate: "Mate connector",
  variable: "Variable",
  derived: "Derived",
  composite: "Composite part",
};

/** What the next click in the view fills. */
type Slot = "parts" | "tools" | "targets" | "axis" | "axis2" | "plane" | "plane2" | "points";
type Way = "free" | "xyz" | "along" | "rotate" | "scale" | "stretch" | "mates" | "copy";

export type Shaping = {
  tool: ShapeTool;
  field: Slot;
  parts: string[];
  tools: string[];
  targets: string[];
  /** A pattern or a mirror repeats whole parts, or steps of one part. */
  whole: boolean;
  of: number[];
  separate: boolean;
  axis: AxisRef;
  axis2: AxisRef;
  plane: PlaneRef;
  count: string;
  distance: string;
  count2: string;
  distance2: string;
  two: boolean;
  centered: boolean;
  angle: string;
  equal: boolean;
  sketch: string;
  even: boolean;
  tangent: boolean;
  op: Combine;
  clear: boolean;
  clearance: string;
  keep: boolean;
  side: "both" | "front" | "back";
  way: Way;
  /** The free move: its shift and its turn, and where the arrows were put. */
  free: Free;
  pivot?: Point;
  x: string;
  y: string;
  z: string;
  sx: string;
  sy: string;
  sz: string;
  copy: boolean;
  type: PlaneType;
  plane2: PlaneRef;
  points: Point[];
  offset: string;
  flip: boolean;
  turn: string;
  from: string;
  to: string;
  name: string;
  value: string;
  closed: boolean;
  /** Read from another project, ready to be added. */
  source?: { feature: Feature; name: string; material: string; color: string };
};

/** How many points it takes. */
const needs = (s: Shaping) => (s.tool === "mate" || s.type === "normal" || s.type === "through" ? 1 : s.type === "threePoints" ? 3 : 0);

export function shaping(tool: ShapeTool, picked: string | undefined, document: Document): Shaping {
  const only = document.parts.some((p) => p.id === picked) ? picked : document.parts.length === 1 ? document.parts[0].id : undefined;
  const parts = only ? [only] : [];
  return {
    tool,
    field: tool === "boolean" ? "tools" : tool === "plane" ? "plane" : tool === "mate" ? "points" : "parts",
    parts,
    tools: tool === "boolean" ? parts : [],
    targets: [],
    whole: true,
    of: [],
    separate: false,
    axis: { kind: tool === "circular" || tool === "mate" ? "z" : "x" },
    axis2: { kind: "y" },
    plane: { kind: tool === "plane" ? "top" : "right" },
    count: tool === "circular" ? "4" : "3",
    distance: "20",
    count2: "2",
    distance2: "20",
    two: false,
    centered: false,
    angle: "360",
    equal: true,
    sketch: document.sketches?.[0]?.id ?? "",
    even: true,
    tangent: true,
    op: "union",
    clear: false,
    clearance: "0.2",
    keep: false,
    side: "both",
    way: "free",
    free: { x: "0", y: "0", z: "0", rx: "0", ry: "0", rz: "0" },
    x: "0",
    y: "0",
    z: tool === "mate" ? "0" : "20",
    sx: "1",
    sy: "1",
    sz: "1",
    copy: false,
    type: "offset",
    plane2: { kind: "top" },
    points: [],
    offset: "20",
    flip: false,
    turn: "0",
    from: mates(document)[0]?.id ?? "",
    to: mates(document)[1]?.id ?? "",
    name: "",
    value: "10",
    closed: false,
  };
}

const patterns = (tool: ShapeTool) => tool === "linear" || tool === "circular" || tool === "curve" || tool === "mirror";

function layoutOf(s: Shaping): Layout {
  switch (s.tool) {
    case "linear": {
      const first = { axis: s.axis, distance: s.distance, count: s.count };
      return { kind: "linear", first, second: s.two ? { axis: s.axis2, distance: s.distance2, count: s.count2 } : undefined, centered: s.centered };
    }
    case "circular":
      return { kind: "circular", axis: s.axis, angle: s.angle, count: s.count, equal: s.equal, centered: s.centered };
    case "curve":
      return { kind: "curve", sketch: s.sketch, count: s.count, spacing: s.even ? undefined : s.distance, tangent: s.tangent };
    default:
      return { kind: "mirror", plane: s.plane };
  }
}

/** The middle of a part, in its own space: where it grows from. */
function middle(mesh: Mesh | null | undefined): Point {
  const points = mesh?.points ?? [];
  return [0, 1, 2].map((axis) => {
    let low = Infinity, high = -Infinity;
    for (let i = axis; i < points.length; i += 3) (low = Math.min(low, points[i])), (high = Math.max(high, points[i]));
    return points.length ? Math.round((low + high) * 500) / 1000 : 0;
  }) as Point;
}

/** Where the arrows stand before the move, as seen: where they were put, or the middle of the picked parts. */
export function pivotOf(s: Shaping, views: View[]): Point {
  if (s.pivot) return s.pivot;
  const picked = views.filter((v) => s.parts.includes(v.id) && v.mesh?.points.length);
  return [0, 1, 2].map((axis) => {
    let low = Infinity, high = -Infinity;
    for (const { mesh, at } of picked) {
      for (let i = axis; i < mesh!.points.length; i += 3) (low = Math.min(low, mesh!.points[i] + at[axis])), (high = Math.max(high, mesh!.points[i] + at[axis]));
    }
    return picked.length ? Math.round((low + high) * 500) / 1000 : 0;
  }) as Point;
}

/** The corners, edge middles and circle centers of the picked parts, as seen. */
export function snapsOf(s: Shaping, views: View[]): Point[] {
  return views.filter((v) => s.parts.includes(v.id) && v.mesh).flatMap(({ mesh, at }) => {
    const point = (i: number) => [0, 1, 2].map((k) => mesh!.lines[i * 3 + k] + at[k]) as Point;
    let first = 0;
    return mesh!.edges.flatMap((edge) => {
      const end = first + edge.count * 2;
      const [a, b] = [point(first), point(end - 1)];
      first = end;
      if (edge.kind === 1) return [edge.center.map((v, k) => v + at[k]) as Point];
      return [a, b, ...(edge.kind === 0 ? [a.map((v, k) => (v + b[k]) / 2) as Point] : [])];
    });
  });
}

const mates = (d: Document) => (d.references ?? []).filter((r) => r.by.kind === "mate");

function definitionOf(s: Shaping): Definition | undefined {
  if (s.points.length < needs(s)) return undefined;
  const [a, b, c] = s.points;
  if (s.tool === "mate") return { kind: "mate", at: a, axis: s.axis, offset: [s.x, s.y, s.z], flip: s.flip, turn: s.turn };
  switch (s.type) {
    case "offset": return { kind: "offset", from: s.plane, distance: s.offset };
    case "mid": return { kind: "mid", a: s.plane, b: s.plane2 };
    case "threePoints": return { kind: "threePoints", a, b, c };
    case "normal": return { kind: "normal", at: a, axis: s.axis };
    case "angle": return { kind: "angle", axis: s.axis, from: s.plane, angle: s.angle };
    case "through": return { kind: "through", from: s.plane, at: a };
  }
}

/** What it changes, once it has all it needs. */
export function commandOf(s: Shaping, views: View[], references: Reference[]): Command | undefined {
  if (s.tool === "plane" || s.tool === "mate") {
    const by = definitionOf(s);
    return by && { do: "setReference", reference: { id: "", name: "", by } };
  }
  if (s.tool === "boolean") {
    const subtract = s.op === "subtract";
    if (subtract ? !s.tools.length || !s.targets.length : s.tools.length < 2) return undefined;
    const clearance = subtract && s.clear ? s.clearance : undefined;
    return { do: "boolean", op: s.op, tools: s.tools, targets: subtract ? s.targets : [], clearance, keep: s.keep };
  }
  if (s.tool === "variable") return s.name.trim() && s.value.trim() ? { do: "setVariable", name: s.name.trim(), value: s.value } : undefined;
  if (s.tool === "derived") return s.source && { do: "addPart", ...s.source };
  if (!s.parts.length) return undefined;
  if (s.tool === "composite") return { do: "setComposite", composite: { id: "", name: s.name, parts: s.parts, closed: s.closed } };
  if (s.tool === "delete") return { do: "deleteParts", parts: s.parts };
  if (s.tool === "split") return { do: "split", parts: s.parts, plane: s.plane, keep: s.side === "both" ? undefined : s.side };
  if (patterns(s.tool)) {
    if (s.tool === "curve" && !s.sketch) return undefined;
    if (!s.whole && !s.of.length) return undefined;
    return { do: "pattern", parts: s.parts, of: s.whole ? [] : s.of, layout: layoutOf(s), separate: s.whole && s.separate };
  }
  const about = middle(views.find((v) => v.id === s.parts[0])?.mesh);
  const moves: Record<Way, Move> = {
    free: { kind: "free", ...s.free, about: pivotOf(s, views) },
    xyz: { kind: "translate", x: s.x, y: s.y, z: s.z },
    along: { kind: "along", axis: s.axis, distance: s.distance },
    rotate: { kind: "rotate", axis: s.axis, angle: s.angle },
    scale: { kind: "scale", x: s.sx, y: s.sx, z: s.sx, about },
    stretch: { kind: "scale", x: s.sx, y: s.sy, z: s.sz, about },
    mates: { kind: "points", from: references.find((r) => r.id === s.from)?.frame?.origin ?? [0, 0, 0], to: references.find((r) => r.id === s.to)?.frame?.origin ?? [0, 0, 0] },
    copy: { kind: "translate", x: "0", y: "0", z: "0" },
  };
  if (s.way === "free" && !s.copy && Object.values(s.free).every((v) => v.trim() === "0")) return undefined;
  if (s.way === "mates" && (!s.from || !s.to || s.from === s.to)) return undefined;
  return { do: "transform", parts: s.parts, by: moves[s.way], copy: s.way === "copy" || s.copy };
}

/** The line of the picked edge: along a straight one, or through the middle of a circle. */
export function axisAt(mesh: Mesh, at: Point): AxisRef | undefined {
  const point = (i: number): Point => [mesh.lines[i * 3], mesh.lines[i * 3 + 1], mesh.lines[i * 3 + 2]];
  const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let first = 0, best = Infinity, found: AxisRef | undefined;
  for (const edge of mesh.edges) {
    const end = first + edge.count * 2;
    for (let i = first; i < end; i += 2) {
      const way = sub(point(i + 1), point(i)), from = sub(at, point(i));
      const t = Math.max(0, Math.min(1, dot(from, way) / (dot(way, way) || 1)));
      const off = sub(from, [way[0] * t, way[1] * t, way[2] * t]);
      const far = dot(off, off);
      if (far >= best) continue;
      best = far;
      if (edge.kind === 0) found = { kind: "line", at: point(first), dir: sub(point(end - 1), point(first)) };
      else if (edge.kind === 1) {
        const normal = cross(sub(point(first), edge.center), sub(point(first + 1), edge.center));
        found = { kind: "line", at: edge.center, dir: normal };
      } else found = undefined;
    }
    first = end;
  }
  return found;
}

/** The corner, middle or center of an edge that is nearest to the click. */
export function snapAt(mesh: Mesh, at: Point): Point {
  const point = (i: number): Point => [mesh.lines[i * 3], mesh.lines[i * 3 + 1], mesh.lines[i * 3 + 2]];
  let first = 0, best = at, near = Infinity;
  for (const edge of mesh.edges) {
    const end = first + edge.count * 2;
    const [a, b] = [point(first), point(end - 1)];
    const found: Point[] = edge.kind === 1 ? [edge.center] : [a, b, ...(edge.kind === 0 ? [a.map((v, i) => (v + b[i]) / 2) as Point] : [])];
    for (const p of found) {
      const far = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
      if (far < near) (near = far), (best = p);
    }
    first = end;
  }
  return best;
}

/** A click on a part, a face, an edge or a plane while a tool is being set up. */
export function given(s: Shaping, part: string | undefined, plane: PlaneRef | undefined, axis: AxisRef | undefined, point?: Point): Shaping {
  if (s.field === "points" && point) return { ...s, points: s.points.length < needs(s) ? [...s.points, point] : [...s.points.slice(0, -1), point] };
  if (s.field === "plane2" && plane) return { ...s, plane2: plane };
  if ((s.field === "axis" || s.field === "axis2") && axis) return { ...s, [s.field]: axis };
  if (s.field === "plane" && plane) return { ...s, plane };
  if ((s.field === "parts" || s.field === "tools" || s.field === "targets") && part) {
    const list = s[s.field];
    const next = list.includes(part) ? list.filter((p) => p !== part) : [...list, part];
    return { ...s, [s.field]: next, ...(s.field === "parts" && next[0] !== s.parts[0] ? { of: [] } : {}) };
  }
  return s;
}

type Props = {
  shaping: Shaping;
  set: (change: Partial<Shaping>) => void;
  document: Document;
  title: (feature: Feature) => string;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};


export function ShapePanel({ shaping: s, set, document, title, error, ready, onAccept, onCancel }: Props) {
  const references = document.references ?? [];
  const called = (id: string | undefined) => references.find((r) => r.id === id)?.name;
  const planeName = (p: PlaneRef) => (p.kind === "face" ? (called(p.reference) ?? "Picked face") : `${p.kind[0].toUpperCase()}${p.kind.slice(1)} plane`);
  const axisName = (a: AxisRef) => (a.kind === "line" ? (called(a.reference) ?? "Picked edge") : `${a.kind.toUpperCase()} axis`);
  const check = (label: string, key: "two" | "centered" | "equal" | "tangent" | "clear" | "keep" | "separate" | "copy" | "even" | "flip" | "closed") => (
    <label className="check"><input type="checkbox" checked={s[key]} onChange={(e) => set({ [key]: e.target.checked })} />{label}</label>
  );
  const seg = <T extends string>(label: string, value: T, options: [T, string][], change: (value: T) => void) => (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => change(id)}>{text}</button>)}
    </div>
  );
  const parts = (label: string, field: "parts" | "tools" | "targets") => (
    <PartPicks
      label={label}
      parts={document.parts}
      chosen={s[field]}
      active={s.field === field}
      onActivate={() => set({ field })}
      onToggle={(id) => set(given({ ...s, field }, id, undefined, undefined))}
    />
  );
  const axis = (label: string, field: "axis" | "axis2") => (
    <fieldset className={s.field === field ? "picks on" : "picks"} onClick={() => s.field !== field && set({ field })}>
      <legend>{label}</legend>
      <div className="item picked"><span className="grow">{axisName(s[field])}</span></div>
      {seg(label, s[field].kind, [["x", "X"], ["y", "Y"], ["z", "Z"]], (kind) => set({ [field]: { kind }, field }))}
      {references.map((r) => <button key={r.id} onClick={() => set({ [field]: { kind: "line", at: r.frame!.origin, dir: r.frame!.normal, reference: r.id }, field })}>{r.name}</button>)}
      {s.field === field && <p className="dim">Or click a straight or round edge.</p>}
    </fieldset>
  );
  const plane = (label: string, field: "plane" | "plane2" = "plane") => (
    <fieldset className={s.field === field ? "picks on" : "picks"} onClick={() => s.field !== field && set({ field })}>
      <legend>{label}</legend>
      <div className="item picked"><span className="grow">{planeName(s[field])}</span></div>
      {seg(label, s[field].kind, [["top", "Top"], ["front", "Front"], ["right", "Right"]], (kind) => set({ [field]: { kind } as PlaneRef, field }))}
      {references.map((r) => <button key={r.id} onClick={() => set({ [field]: { kind: "face", normal: r.frame!.normal, offset: r.frame!.normal.reduce((sum, n, i) => sum + n * r.frame!.origin[i], 0), reference: r.id }, field })}>{r.name}</button>)}
      {s.field === field && <p className="dim">Or click a flat face or a plane.</p>}
    </fieldset>
  );
  const points = () => (
    <fieldset className={s.field === "points" ? "picks on" : "picks"} onClick={() => s.field !== "points" && set({ field: "points" })}>
      <legend>{needs(s) > 1 ? "Points" : "Point"}</legend>
      {s.points.slice(0, needs(s)).map((p, i) => (
        <div className="item picked" key={i}>
          <span className="grow cut">{p.map((v) => Math.round(v * 100) / 100).join(", ")}</span>
          <button title="Remove" aria-label={`Remove point ${i + 1}`} onClick={() => set({ points: s.points.filter((_, k) => k !== i) })}>×</button>
        </div>
      ))}
      {s.points.length < needs(s) && <p className="dim">Click near a corner, a middle of an edge or a circle.</p>}
    </fieldset>
  );
  const count = (label: string, key: "count" | "count2") => <Field label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const length = (label: string, key: "distance" | "distance2" | "x" | "y" | "z" | "clearance" | "offset") => <Length label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const number = (label: string, key: "angle" | "turn" | "sx" | "sy" | "sz") => <Field label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const steps = document.parts.find((p) => p.id === s.parts[0])?.features ?? [];
  const repeatable = steps.flatMap((f, i) => (["extrude", "sketchExtrude", "profileExtrude", "hole"].includes(f.kind) && i > 0 ? [[f, i] as const] : []));

  return (
    <>
      <h2>{SHAPE_NAMES[s.tool]}</h2>
      {patterns(s.tool) && seg("Repeats", s.whole ? "part" : "feature", [["part", "Parts"], ["feature", "Features"]], (v) => set({ whole: v === "part", of: [], parts: s.parts.slice(0, 1), field: "parts" }))}
      {!["boolean", "plane", "mate", "variable", "derived"].includes(s.tool) && parts(s.tool === "delete" ? "Parts to delete" : patterns(s.tool) ? (s.whole ? "Parts to repeat" : "Part") : "Parts", "parts")}
      {patterns(s.tool) && !s.whole && (
        <fieldset>
          <legend>Features to repeat</legend>
          {repeatable.map(([f, i]) => (
            <label className="check" key={i}>
              <input type="checkbox" checked={s.of.includes(i)} onChange={(e) => set({ of: e.target.checked ? [...s.of, i].sort((a, b) => a - b) : s.of.filter((x) => x !== i) })} />
              {title(f)} {i + 1}
            </label>
          ))}
          {!repeatable.length && <p className="dim">Only extrudes, cuts and holes after the first one can be repeated.</p>}
        </fieldset>
      )}
      {patterns(s.tool) && s.whole && seg("Result", s.separate ? "new" : "add", [["add", "Add"], ["new", "New parts"]], (v) => set({ separate: v === "new" }))}

      {s.tool === "linear" && (
        <>
          {axis("Direction", "axis")}
          {length("Distance", "distance")}
          {count("Instance count", "count")}
          {check("Centered", "centered")}
          {check("Second direction", "two")}
          {s.two && (
            <>
              {axis("Direction 2", "axis2")}
              {length("Distance 2", "distance2")}
              {count("Instance count 2", "count2")}
            </>
          )}
        </>
      )}
      {s.tool === "circular" && (
        <>
          {axis("Axis of pattern", "axis")}
          {number("Angle (°)", "angle")}
          {count("Instance count", "count")}
          {check("Equal spacing", "equal")}
          {check("Centered", "centered")}
        </>
      )}
      {s.tool === "curve" && (
        <>
          {document.sketches?.length ? (
            <Choice label="Path" value={s.sketch} options={document.sketches.map((k) => [k.id, k.name] as const)} onChange={(sketch) => set({ sketch })} />
          ) : (
            <p className="dim">Draw the path as a sketch first.</p>
          )}
          {count("Instance count", "count")}
          {check("Equal spacing", "even")}
          {!s.even && length("Spacing", "distance")}
          {check("Turn with the path", "tangent")}
        </>
      )}
      {s.tool === "mirror" && plane("Mirror plane")}

      {s.tool === "plane" && (
        <>
          <Choice
            label="Type"
            value={s.type}
            options={[["offset", "Offset"], ["mid", "Mid plane"], ["threePoints", "Three points"], ["normal", "Point normal"], ["angle", "Line angle"], ["through", "Through point"]] as const}
            onChange={(type) => set({ type, points: [], field: type === "threePoints" || type === "normal" || type === "through" ? "points" : type === "angle" ? "axis" : "plane" })}
          />
          {(s.type === "offset" || s.type === "through" || s.type === "angle") && plane(s.type === "offset" ? "From" : "Plane")}
          {s.type === "mid" && <>{plane("First plane")}{plane("Second plane", "plane2")}</>}
          {needs(s) > 0 && points()}
          {(s.type === "normal" || s.type === "angle") && axis("Line", "axis")}
          {s.type === "offset" && length("Distance", "offset")}
          {s.type === "angle" && number("Angle (°)", "angle")}
        </>
      )}
      {s.tool === "mate" && (
        <>
          {points()}
          {axis("Z axis", "axis")}
          {check("Flip primary axis", "flip")}
          {number("Turn (°)", "turn")}
          {length("Move X", "x")}
          {length("Move Y", "y")}
          {length("Move Z", "z")}
        </>
      )}

      {s.tool === "variable" && (
        <>
          <Field label="Name" value={s.name} onCommit={(name) => set({ name })} />
          <Field label="Value" value={s.value} onCommit={(value) => set({ value })} />
          <p className="dim">A number or a formula. Use the name in any size.</p>
        </>
      )}
      {s.tool === "composite" && (
        <>
          <Field label="Name" value={s.name} onCommit={(name) => set({ name })} />
          {check("Closed (parts are used up)", "closed")}
        </>
      )}
      {s.tool === "derived" && <Source set={set} />}

      {s.tool === "boolean" && (
        <>
          {seg("Operation", s.op, [["union", "Union"], ["subtract", "Subtract"], ["intersect", "Intersect"]], (op) => set({ op, field: "tools", tools: op === "subtract" ? [] : s.tools, targets: op === "subtract" ? s.tools : [] }))}
          {parts("Tools", "tools")}
          {s.op === "subtract" && parts("Targets", "targets")}
          {s.op === "subtract" && check("Offset (clearance)", "clear")}
          {s.op === "subtract" && s.clear && length("Clearance", "clearance")}
          {check("Keep tools", "keep")}
        </>
      )}
      {s.tool === "split" && (
        <>
          {plane("Split with")}
          {seg("Keep", s.side, [["both", "Both sides"], ["front", "Front"], ["back", "Back"]], (side) => set({ side }))}
        </>
      )}
      {s.tool === "transform" && (
        <>
          <Choice
            label="Type"
            value={s.way}
            options={[["free", "Move"], ["xyz", "Translate by XYZ"], ["along", "Translate by distance"], ["rotate", "Rotate"], ["scale", "Scale uniformly"], ["stretch", "Scale by axis"], ["mates", "Mate to mate"], ["copy", "Copy in place"]] as const}
            onChange={(way) => set({ way, field: way === "along" || way === "rotate" ? "axis" : "parts" })}
          />
          {s.way === "free" && (
            <>
              {(["x", "y", "z"] as const).map((k) => <Length key={k} label={k.toUpperCase()} value={s.free[k]} onCommit={(v) => set({ free: { ...s.free, [k]: v } })} />)}
              {(["x", "y", "z"] as const).map((k) => <Field key={k} label={`Turn ${k.toUpperCase()} (°)`} value={s.free[`r${k}`]} onCommit={(v) => set({ free: { ...s.free, [`r${k}`]: v } })} />)}
              <button aria-pressed={s.field === "points"} onClick={() => set({ field: s.field === "points" ? "parts" : "points" })}>Set pivot</button>
              <p className="dim">{s.field === "points" ? "Click near a corner, a middle of an edge or a circle." : "Drag an arrow, square or ring. Ctrl: fine."}</p>
            </>
          )}
          {s.way === "xyz" && <>{length("X", "x")}{length("Y", "y")}{length("Z", "z")}</>}
          {(s.way === "along" || s.way === "rotate") && axis(s.way === "rotate" ? "Axis" : "Direction", "axis")}
          {s.way === "along" && length("Distance", "distance")}
          {s.way === "rotate" && number("Angle (°)", "angle")}
          {s.way === "scale" && number("Scale", "sx")}
          {s.way === "stretch" && <>{number("Scale X", "sx")}{number("Scale Y", "sy")}{number("Scale Z", "sz")}</>}
          {s.way === "mates" && (mates(document).length > 1 ? (
            <>
              <Choice label="From" value={s.from} options={mates(document).map((r) => [r.id, r.name] as const)} onChange={(from) => set({ from })} />
              <Choice label="To" value={s.to} options={mates(document).map((r) => [r.id, r.name] as const)} onChange={(to) => set({ to })} />
            </>
          ) : <p className="dim">Add two mate connectors first.</p>)}
          {s.way !== "copy" && check("Copy part", "copy")}
        </>
      )}

      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready} onClick={onAccept}>Accept</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

type PicksProps = {
  label: string;
  parts: { id: string; name: string }[];
  chosen: string[];
  /** Set while a click in the view fills it. */
  active: boolean;
  onActivate: () => void;
  onToggle: (id: string) => void;
};

/** The picked parts, and a box to search for more. Only picked and searched parts are listed. */
export function PartPicks({ label, parts, chosen, active, onActivate, onToggle }: PicksProps) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? parts.filter((p) => !chosen.includes(p.id) && words.every((w) => p.name.toLowerCase().includes(w))) : [];
  const add = (id: string) => (onToggle(id), setQuery(""));
  return (
    <fieldset className={active ? "picks on" : "picks"} onClick={() => !active && onActivate()}>
      <legend>{label}</legend>
      {chosen.map((id) => {
        const name = parts.find((p) => p.id === id)?.name ?? id;
        return (
          <div className="item on picked" key={id}>
            <span className="grow cut">{name}</span>
            <button title="Remove" aria-label={`Remove ${name}`} onClick={() => onToggle(id)}>{icons.close}</button>
          </div>
        );
      })}
      <input
        type="search"
        aria-label={`Search ${label.toLowerCase()}`}
        placeholder={active ? "Click in the view or search" : "Click to pick"}
        value={query}
        onFocus={() => !active && onActivate()}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // With a search typed, the keys are for it and not for the dialog.
          if (!query || (e.key !== "Enter" && e.key !== "Escape")) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") setQuery("");
          else if (found.length) add(found[0].id);
        }}
      />
      {found.map((p) => <button className="found cut" key={p.id} onClick={() => add(p.id)}>{p.name}</button>)}
      {!!words.length && !found.length && <p className="dim">No other part matches.</p>}
    </fieldset>
  );
}

/** Picks a part of a project, as it is now or at a named version. */
function Source({ set }: { set: (change: Partial<Shaping>) => void }) {
  const [projects, setProjects] = useState<Card[]>([]);
  const [project, setProject] = useState("");
  const [found, setFound] = useState<[Document, Tag[]]>();
  const [version, setVersion] = useState("");
  const [part, setPart] = useState("");
  const [error, setError] = useState("");
  useEffect(() => void api.projects().then((all) => setProjects(all.filter((p) => !p.failure)), (e) => setError(String(e))), []);
  useEffect(() => {
    setFound(undefined);
    setVersion("");
    setPart("");
    if (project) void api.sources(project).then(setFound, (e) => setError(String(e)));
  }, [project]);
  useEffect(() => {
    set({ source: undefined });
    setError("");
    const of = found?.[0].parts.find((p) => p.id === part);
    if (!of) return;
    let old = false;
    void api.derived(project, part, version || null).then(
      (feature) => !old && set({ source: { feature, name: of.name, material: of.material, color: of.color } }),
      (e) => !old && setError(String(e)),
    );
    return () => void (old = true);
  }, [project, part, version]);
  return (
    <>
      <Choice label="Project" value={project} options={[["", "Pick one"], ...projects.map((p) => [p.id, p.name] as const)]} onChange={setProject} />
      {found && <Choice label="Version" value={version} options={[["", "Current"], ...found[1].map((t) => [t.hash, t.name] as const)]} onChange={setVersion} />}
      {found && <Choice label="Part" value={part} options={[["", "Pick one"], ...found[0].parts.map((p) => [p.id, p.name] as const)]} onChange={setPart} />}
      {error && <p className="bad">{error}</p>}
    </>
  );
}
