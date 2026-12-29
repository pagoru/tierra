/** A pattern, mirror, boolean, split, transform or delete being set up, after Onshape. */
import type { AxisRef, Combine, Command, Document, Feature, Layout, Mesh, Move, PlaneRef, Point, View } from "../api";
import { Choice, Field, Length } from "../ui";

export type ShapeTool = "linear" | "circular" | "curve" | "mirror" | "boolean" | "split" | "transform" | "delete";

export const SHAPE_NAMES: Record<ShapeTool, string> = {
  linear: "Linear pattern",
  circular: "Circular pattern",
  curve: "Curve pattern",
  mirror: "Mirror",
  boolean: "Boolean",
  split: "Split",
  transform: "Transform",
  delete: "Delete part",
};

/** What the next click in the view fills. */
type Slot = "parts" | "tools" | "targets" | "axis" | "axis2" | "plane";
type Way = "xyz" | "along" | "rotate" | "scale" | "stretch" | "copy";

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
  x: string;
  y: string;
  z: string;
  sx: string;
  sy: string;
  sz: string;
  copy: boolean;
};

export function shaping(tool: ShapeTool, picked: string | undefined, document: Document): Shaping {
  const only = picked ?? (document.parts.length === 1 ? document.parts[0].id : undefined);
  const parts = only ? [only] : [];
  return {
    tool,
    field: tool === "boolean" ? "tools" : "parts",
    parts,
    tools: tool === "boolean" ? parts : [],
    targets: [],
    whole: true,
    of: [],
    separate: false,
    axis: { kind: tool === "circular" ? "z" : "x" },
    axis2: { kind: "y" },
    plane: { kind: "right" },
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
    way: "xyz",
    x: "0",
    y: "0",
    z: "20",
    sx: "1",
    sy: "1",
    sz: "1",
    copy: false,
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

/** What it changes, once it has all it needs. */
export function commandOf(s: Shaping, views: View[]): Command | undefined {
  if (s.tool === "boolean") {
    const subtract = s.op === "subtract";
    if (subtract ? !s.tools.length || !s.targets.length : s.tools.length < 2) return undefined;
    const clearance = subtract && s.clear ? s.clearance : undefined;
    return { do: "boolean", op: s.op, tools: s.tools, targets: subtract ? s.targets : [], clearance, keep: s.keep };
  }
  if (!s.parts.length) return undefined;
  if (s.tool === "delete") return { do: "deleteParts", parts: s.parts };
  if (s.tool === "split") return { do: "split", parts: s.parts, plane: s.plane, keep: s.side === "both" ? undefined : s.side };
  if (patterns(s.tool)) {
    if (s.tool === "curve" && !s.sketch) return undefined;
    if (!s.whole && !s.of.length) return undefined;
    return { do: "pattern", parts: s.parts, of: s.whole ? [] : s.of, layout: layoutOf(s), separate: s.whole && s.separate };
  }
  const about = middle(views.find((v) => v.id === s.parts[0])?.mesh);
  const moves: Record<Way, Move> = {
    xyz: { kind: "translate", x: s.x, y: s.y, z: s.z },
    along: { kind: "along", axis: s.axis, distance: s.distance },
    rotate: { kind: "rotate", axis: s.axis, angle: s.angle },
    scale: { kind: "scale", x: s.sx, y: s.sx, z: s.sx, about },
    stretch: { kind: "scale", x: s.sx, y: s.sy, z: s.sz, about },
    copy: { kind: "translate", x: "0", y: "0", z: "0" },
  };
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

/** A click on a part, a face, an edge or a plane while a tool is being set up. */
export function given(s: Shaping, part: string | undefined, plane: PlaneRef | undefined, axis: AxisRef | undefined): Shaping {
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

const planeName = (p: PlaneRef) => (p.kind === "face" ? "Picked face" : `${p.kind[0].toUpperCase()}${p.kind.slice(1)} plane`);
const axisName = (a: AxisRef) => (a.kind === "line" ? "Picked edge" : `${a.kind.toUpperCase()} axis`);

export function ShapePanel({ shaping: s, set, document, title, error, ready, onAccept, onCancel }: Props) {
  const name = (id: string) => document.parts.find((p) => p.id === id)?.name ?? id;
  const check = (label: string, key: "two" | "centered" | "equal" | "tangent" | "clear" | "keep" | "separate" | "copy" | "even") => (
    <label className="check"><input type="checkbox" checked={s[key]} onChange={(e) => set({ [key]: e.target.checked })} />{label}</label>
  );
  const seg = <T extends string>(label: string, value: T, options: [T, string][], change: (value: T) => void) => (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} aria-pressed={value === id} onClick={() => change(id)}>{text}</button>)}
    </div>
  );
  /** A list of picked parts. Click it to have the view fill it. */
  const parts = (label: string, field: "parts" | "tools" | "targets") => (
    <fieldset className={s.field === field ? "picks on" : "picks"} onClick={() => s.field !== field && set({ field })}>
      <legend>{label}</legend>
      {document.parts.map((p) => (
        <label className="check" key={p.id}>
          <input type="checkbox" checked={s[field].includes(p.id)} onChange={() => set({ ...given({ ...s, field }, p.id, undefined, undefined) })} />
          {name(p.id)}
        </label>
      ))}
    </fieldset>
  );
  const axis = (label: string, field: "axis" | "axis2") => (
    <fieldset className={s.field === field ? "picks on" : "picks"} onClick={() => s.field !== field && set({ field })}>
      <legend>{label}</legend>
      <div className="item picked"><span className="grow">{axisName(s[field])}</span></div>
      {seg(label, s[field].kind, [["x", "X"], ["y", "Y"], ["z", "Z"]], (kind) => set({ [field]: { kind }, field }))}
      {s.field === field && <p className="dim">Or click a straight or round edge.</p>}
    </fieldset>
  );
  const plane = (label: string) => (
    <fieldset className={s.field === "plane" ? "picks on" : "picks"} onClick={() => s.field !== "plane" && set({ field: "plane" })}>
      <legend>{label}</legend>
      <div className="item picked"><span className="grow">{planeName(s.plane)}</span></div>
      {seg(label, s.plane.kind, [["top", "Top"], ["front", "Front"], ["right", "Right"]], (kind) => set({ plane: { kind } as PlaneRef, field: "plane" }))}
      {s.field === "plane" && <p className="dim">Or click a flat face or a plane.</p>}
    </fieldset>
  );
  const count = (label: string, key: "count" | "count2") => <Field label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const length = (label: string, key: "distance" | "distance2" | "x" | "y" | "z" | "clearance") => <Length label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const number = (label: string, key: "angle" | "sx" | "sy" | "sz") => <Field label={label} value={s[key]} onCommit={(value) => set({ [key]: value })} />;
  const steps = document.parts.find((p) => p.id === s.parts[0])?.features ?? [];
  const repeatable = steps.flatMap((f, i) => (["extrude", "sketchExtrude", "profileExtrude", "hole"].includes(f.kind) && i > 0 ? [[f, i] as const] : []));

  return (
    <>
      <h2>{SHAPE_NAMES[s.tool]}</h2>
      {patterns(s.tool) && seg("Repeats", s.whole ? "part" : "feature", [["part", "Parts"], ["feature", "Features"]], (v) => set({ whole: v === "part", of: [], parts: s.parts.slice(0, 1), field: "parts" }))}
      {s.tool !== "boolean" && parts(s.tool === "delete" ? "Parts to delete" : patterns(s.tool) ? (s.whole ? "Parts to repeat" : "Part") : "Parts", "parts")}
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
            options={[["xyz", "Translate by XYZ"], ["along", "Translate by distance"], ["rotate", "Rotate"], ["scale", "Scale uniformly"], ["stretch", "Scale by axis"], ["copy", "Copy in place"]] as const}
            onChange={(way) => set({ way, field: way === "along" || way === "rotate" ? "axis" : "parts" })}
          />
          {s.way === "xyz" && <>{length("X", "x")}{length("Y", "y")}{length("Z", "z")}</>}
          {(s.way === "along" || s.way === "rotate") && axis(s.way === "rotate" ? "Axis" : "Direction", "axis")}
          {s.way === "along" && length("Distance", "distance")}
          {s.way === "rotate" && number("Angle (°)", "angle")}
          {s.way === "scale" && number("Scale", "sx")}
          {s.way === "stretch" && <>{number("Scale X", "sx")}{number("Scale Y", "sy")}{number("Scale Z", "sz")}</>}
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
