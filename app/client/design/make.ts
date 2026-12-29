/** The feature being set up with extrude, revolve, sweep, loft, thicken, enclose or rib: the choices,
 *  what was picked besides the profiles, and the feature they add up to. */
import type { Axis, MadeBody, Document, FaceRef, Feature, Op, Path, Plane, EnclosePlane, Point, Profile, Until } from "../api";
import { profiles, type Pick } from "./pick";

export type Kind = "extrude" | "revolve" | "sweep" | "loft" | "thicken" | "enclose" | "rib";
export const KINDS: Record<Kind, string> = { extrude: "Extrude", revolve: "Revolve", sweep: "Sweep", loft: "Loft", thicken: "Thicken", enclose: "Enclose", rib: "Rib" };

/** What a click in the view fills, besides the profiles. */
export type Slot = "profile" | "target" | "axis" | "direction" | "path" | "control" | "along";

type EdgePick = { part: string; at: Point };

export type Setup = {
  kind: Kind;
  /** The feature that is being changed, instead of a new one. */
  edit?: { part: string; index: number };
  slot: Slot;
  op: Op;
  /** Picked by hand. Until then, the one part that is touched. */
  scope?: string[];
  all: boolean;
  make: "solid" | "surface" | "thin";
  wall: "one" | "two" | "mid";
  wall1: string;
  wall2: string;
  wallFlip: boolean;
  /** Extrude. */
  end: "blind" | "next" | "face" | "part" | "vertex" | "through";
  depth: string;
  endOffset: string;
  /** Picked by hand. Until then, a cut from a face goes into its part. */
  reverse?: boolean;
  symmetric: boolean;
  second: boolean;
  secondThrough: boolean;
  secondDepth: string;
  directionOn: boolean;
  direction: string;
  startOn: boolean;
  startOffset: string;
  draftOn: boolean;
  draft: string;
  draftOut: boolean;
  /** Revolve: `full` or an end. */
  turn: "full" | "blind" | "next" | "face" | "part" | "vertex";
  angle: string;
  secondAngle: string;
  axis: string;
  /** Sweep and loft. */
  path: string;
  control: "none" | "keep" | "faces" | "direction";
  lock: string;
  twist: "none" | "turns" | "angle" | "pitch";
  twistValue: string;
  scaleOn: boolean;
  scale: string;
  full: boolean;
  startLeave: "none" | "normal" | "tangent" | "along";
  startMagnitude: string;
  endLeave: "none" | "normal" | "tangent" | "along";
  endMagnitude: string;
  along: string;
  connect: boolean;
  connectTurn: string;
  pathOn: boolean;
  /** Thicken and rib. */
  thickness: string;
  thickness2: string;
  mid: boolean;
  normal: boolean;
  extend: boolean;
  merge: boolean;
  /** Picked parts: what to run up to, surfaces to thicken, parts to enclose with or to rib. */
  target?: string;
  face?: FaceRef;
  vertex?: EdgePick;
  controlFace?: FaceRef;
  /** Edges picked in the view, for the axis, the direction or the path. */
  edges: Partial<Record<"axis" | "direction" | "path" | "lock" | "along", EdgePick[]>>;
  parts: string[];
  planes: string[];
};

export function blankSetup(kind: Kind): Setup {
  return {
    kind, slot: "profile", op: kind === "rib" ? "add" : "new", all: false, make: "solid", wall: "one", wall1: "1", wall2: "1", wallFlip: false,
    end: "blind", depth: "10", endOffset: "0", symmetric: false, second: false, secondThrough: false, secondDepth: "5",
    directionOn: false, direction: "z", startOn: false, startOffset: "5", draftOn: false, draft: "3", draftOut: false,
    turn: "full", angle: "180", secondAngle: "45", axis: "z",
    path: "", control: "none", lock: "z", twist: "none", twistValue: "1", scaleOn: false, scale: "0.5", full: false,
    startLeave: "none", startMagnitude: "1", endLeave: "none", endMagnitude: "1", along: "z", connect: false, connectTurn: "45", pathOn: false,
    thickness: "2", thickness2: "0", mid: false, normal: false, extend: true, merge: true, edges: {}, parts: [], planes: [],
  };
}

/** `x`, `y`, `z`, `line:<sketch>:<entity>` or `edge` (picked in the view). */
export function axisOf(text: string, edges: EdgePick[] | undefined): Axis | undefined {
  if (text === "x" || text === "y" || text === "z") return { kind: "world", axis: text };
  if (text === "edge") return edges?.[0] && { kind: "edge", ...edges[0] };
  const [, sketch, entity] = text.split(":");
  return sketch ? { kind: "line", sketch, entity: Number(entity) } : undefined;
}

const axisText = (axis: Axis) => (axis.kind === "world" ? axis.axis : axis.kind === "edge" ? "edge" : `line:${axis.sketch}:${axis.entity}`);
const axisEdges = (axis: Axis | undefined) => (axis?.kind === "edge" ? [{ part: axis.part, at: axis.at }] : undefined);

/** `edge` (picked in the view) or a sketch's id. */
function pathOf(s: Setup): Path | undefined {
  if (s.path === "edge") {
    const edges = s.edges.path;
    return edges?.length ? { kind: "edges", part: edges[0].part, points: edges.map((e) => e.at) } : undefined;
  }
  return s.path ? { kind: "sketch", sketch: s.path } : undefined;
}

function untilOf(end: string, s: Setup): Until | undefined | null {
  if (end === "next") return { kind: "next" };
  if (end === "face") return s.face ? { kind: "face", face: s.face } : null;
  if (end === "part") return s.target ? { kind: "part", part: s.target } : null;
  if (end === "vertex") return s.vertex ? { kind: "vertex", vertex: s.vertex } : null;
  return undefined;
}

function bodyOf(s: Setup): MadeBody {
  if (s.make === "surface") return { surface: true };
  if (s.make !== "thin") return {};
  return { thin: { wall: s.wall, t1: s.wall1, t2: s.wall === "two" ? s.wall2 : "", flip: s.wallFlip } };
}

const faces = (picks: Pick[]) => picks.flatMap((p) => (p.kind === "face" ? [p.ref] : []));

/** What it needs before there is anything to show: said under the fields. */
export function missing(s: Setup, picks: Pick[]): string {
  const profile = picks.length > 0;
  switch (s.kind) {
    case "extrude":
      if (!profile) return "Click a region of a sketch or a flat face.";
      return untilOf(s.end, s) === null ? "Click the end in the view." : "";
    case "revolve":
      if (!profile) return "Click a region of a sketch or a flat face.";
      if (!axisOf(s.axis, s.edges.axis)) return "Click a straight edge for the axis.";
      return untilOf(s.turn, s) === null ? "Click the end in the view." : "";
    case "sweep":
      if (!profile) return "Click the profile: a region or a flat face.";
      if (!pathOf(s)) return "Pick the path.";
      return s.control === "faces" && !s.controlFace ? "Click the face to lock to." : "";
    case "loft":
      return picks.length < 2 ? "Click two or more profiles, in order." : "";
    case "thicken":
      return faces(picks).length || s.parts.length ? "" : "Click the faces to thicken.";
    case "enclose":
      return faces(picks).length || s.parts.length || s.planes.length ? "" : "Pick what closes off the space.";
    case "rib":
      if (!s.path) return "Pick the sketch with the rib's lines.";
      return s.parts.length ? "" : "Pick the parts it runs up to.";
  }
}

export function featureOf(s: Setup, picks: Pick[], reverse: boolean): Feature | undefined {
  if (missing(s, picks)) return undefined;
  const made: Profile[] = profiles(picks);
  const op = s.make === "surface" && ["extrude", "revolve", "sweep", "loft"].includes(s.kind) ? "new" : s.op;
  switch (s.kind) {
    case "extrude": {
      const until = untilOf(s.end, s) ?? undefined;
      return {
        kind: "profileExtrude", profiles: made, op, depth: s.depth, reverse, through: s.end === "through",
        ...(until && { until, endOffset: s.endOffset }),
        ...(s.directionOn && { direction: axisOf(s.direction, s.edges.direction) }),
        ...(s.startOn && { startOffset: s.startOffset }),
        ...(s.symmetric && !until && { symmetric: true }),
        ...(s.second && !s.symmetric && { second: { through: s.secondThrough, depth: s.secondDepth } }),
        ...(s.draftOn && s.make !== "surface" && { draft: { angle: s.draft, outward: s.draftOut } }),
        ...bodyOf(s),
      };
    }
    case "revolve": {
      const until = untilOf(s.turn, s) ?? undefined;
      return {
        kind: "revolve", profiles: made, op, axis: axisOf(s.axis, s.edges.axis)!, reverse, symmetric: s.turn === "blind" && s.symmetric,
        ...(s.turn === "blind" && { angle: s.angle }),
        ...(until && { until, endOffset: s.endOffset }),
        ...(s.turn !== "full" && s.second && !s.symmetric && { second: s.secondAngle }),
        ...bodyOf(s),
      };
    }
    case "sweep":
      return {
        kind: "sweep", profiles: made, op, path: pathOf(s)!, reverse, full: s.full,
        control: s.control === "faces" ? { kind: "faces", face: s.controlFace! } : s.control === "direction" ? { kind: "direction", axis: axisOf(s.lock, s.edges.lock) ?? { kind: "world", axis: "z" } } : { kind: s.control },
        ...(s.twist !== "none" && { twist: { by: s.twist, value: s.twistValue } }),
        ...(s.scaleOn && { endScale: s.scale }),
        ...bodyOf(s),
      };
    case "loft": {
      const condition = (leave: Setup["startLeave"], magnitude: string) =>
        leave === "none" ? undefined : { leave, magnitude, ...(leave === "along" && { axis: axisOf(s.along, s.edges.along) }) };
      return {
        kind: "loft", profiles: picks.flatMap((p) => profiles([p])), op,
        start: condition(s.startLeave, s.startMagnitude), end: condition(s.endLeave, s.endMagnitude),
        ...(s.connect && { turn: s.connectTurn }),
        ...(s.pathOn && { path: pathOf(s) }),
        ...bodyOf(s),
      };
    }
    case "thicken":
      return { kind: "thicken", faces: faces(picks), surfaces: s.parts, op, t1: s.thickness, t2: s.mid ? "0" : s.thickness2, mid: s.mid, reverse };
    case "enclose": {
      const planes: EnclosePlane[] = s.planes.map((p) => (p === "top" || p === "front" || p === "right" ? { kind: "world", plane: p as Plane } : { kind: "sketch", sketch: p }));
      return { kind: "enclose", planes, faces: faces(picks), parts: s.parts, op };
    }
    case "rib":
      return { kind: "rib", sketch: s.path, op, parts: s.parts, thickness: s.thickness, normal: s.normal, reverse, draft: s.draftOn ? s.draft : "0", extend: s.extend };
  }
}

const picksOf = (made: Profile[]): Pick[] =>
  made.flatMap((p): Pick[] =>
    p.kind === "face" ? [{ kind: "face", ref: p.face }] : p.regions?.length ? p.regions.map((at) => ({ kind: "region", sketch: p.sketch, at })) : [{ kind: "sketch", sketch: p.sketch }],
  );
const facePicks = (all: FaceRef[]): Pick[] => all.map((ref) => ({ kind: "face", ref }));

/** A feature of the part `part`, opened again to change it. */
export function setupOf(f: Feature, document: Document, edit: { part: string; index: number }): { setup: Setup; picks: Pick[] } | undefined {
  const body = (b: MadeBody): Partial<Setup> =>
    b.surface ? { make: "surface" } : b.thin ? { make: "thin", wall: b.thin.wall, wall1: b.thin.t1, wall2: b.thin.t2 || "1", wallFlip: !!b.thin.flip } : {};
  const until = (u: Until | undefined): Partial<Setup> =>
    !u ? {} : u.kind === "face" ? { face: u.face } : u.kind === "part" ? { target: u.part } : u.kind === "vertex" ? { vertex: u.vertex } : {};
  const path = (p: Path): Partial<Setup> => (p.kind === "sketch" ? { path: p.sketch } : { path: "edge", edges: { path: p.points.map((at) => ({ part: p.part, at })) } });
  const start = (kind: Kind, change: Partial<Setup>, picks: Pick[]) => ({ setup: { ...blankSetup(kind), edit, ...change }, picks });
  const profileOp = (op: Op, scope = edit.part): Partial<Setup> => ({ op, scope: [scope] });
  switch (f.kind) {
    case "profileExtrude":
      return start("extrude", {
        ...profileOp(f.op), depth: f.depth, reverse: !!f.reverse, end: f.until?.kind ?? (f.through ? "through" : "blind"), ...until(f.until), ...body(f),
        endOffset: f.endOffset ?? "0", symmetric: !!f.symmetric, second: !!f.second, secondThrough: !!f.second?.through, secondDepth: f.second?.depth || "5",
        directionOn: !!f.direction, ...(f.direction && { direction: axisText(f.direction), edges: { direction: axisEdges(f.direction) } }),
        startOn: !!f.startOffset, startOffset: f.startOffset ?? "5", draftOn: !!f.draft, draft: f.draft?.angle ?? "3", draftOut: !!f.draft?.outward,
      }, picksOf(f.profiles));
    case "revolve":
      return start("revolve", {
        ...profileOp(f.op), reverse: f.reverse, symmetric: f.symmetric, turn: f.until?.kind ?? (f.angle ? "blind" : "full"), ...until(f.until), ...body(f),
        angle: f.angle ?? "180", endOffset: f.endOffset ?? "0", second: !!f.second, secondAngle: f.second ?? "45",
        axis: axisText(f.axis), edges: { axis: axisEdges(f.axis) },
      }, picksOf(f.profiles));
    case "sweep": {
      const lock = f.control?.kind === "direction" ? f.control.axis : undefined;
      const made = path(f.path);
      return start("sweep", {
        ...profileOp(f.op), reverse: f.reverse, full: f.full, ...body(f), ...made, control: f.control?.kind ?? "none",
        ...(f.control?.kind === "faces" && { controlFace: f.control.face }), ...(lock && { lock: axisText(lock), edges: { ...made.edges, lock: axisEdges(lock) } }),
        twist: f.twist?.by ?? "none", twistValue: f.twist?.value ?? "1", scaleOn: !!f.endScale, scale: f.endScale ?? "0.5",
      }, picksOf(f.profiles));
    }
    case "loft": {
      const along = f.start?.axis ?? f.end?.axis;
      const made = f.path ? path(f.path) : {};
      return start("loft", {
        ...profileOp(f.op), ...body(f), ...made, pathOn: !!f.path, connect: !!f.turn, connectTurn: f.turn ?? "45",
        startLeave: f.start?.leave ?? "none", startMagnitude: f.start?.magnitude ?? "1", endLeave: f.end?.leave ?? "none", endMagnitude: f.end?.magnitude ?? "1",
        ...(along && { along: axisText(along), edges: { ...made.edges, along: axisEdges(along) } }),
      }, picksOf(f.profiles));
    }
    case "thicken":
      return start("thicken", { ...profileOp(f.op), thickness: f.t1, thickness2: f.t2 ?? "0", mid: f.mid, reverse: f.reverse, parts: f.surfaces }, facePicks(f.faces));
    case "enclose":
      return start("enclose", { ...profileOp(f.op), parts: f.parts, planes: f.planes.map((p) => (p.kind === "world" ? p.plane : p.sketch)) }, facePicks(f.faces));
    case "rib":
      return start("rib", { ...profileOp(f.op), path: f.sketch, parts: f.parts, thickness: f.thickness, normal: f.normal, reverse: f.reverse, draftOn: !!f.draft && f.draft !== "0", draft: f.draft && f.draft !== "0" ? f.draft : "3", extend: f.extend }, []);
    default:
      return document && undefined;
  }
}
