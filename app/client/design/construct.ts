/** The curve and surface tools of the Part Studio toolbar, and the fields of each. */
import type { Body, Source } from "../api";

/** What a click adds: a whole thing, an edge, or a face. `many` keeps the earlier picks. */
type Pick = { pick: string; take: "whole" | "edge" | "face"; many?: boolean; optional?: boolean };
type Value =
  | { key: string; label: string; start: string; type?: "length" | "number" | "points"; when?: [string, string] }
  | { key: string; label: string; start: string; type: "choice"; options: string[]; when?: [string, string] }
  | { key: string; label: string; start: string; type: "check"; when?: [string, string] };
export type Tool = { name: string; picks?: Pick[]; values?: Value[]; note?: string };

const flip: Value = { key: "flip", label: "Opposite direction", start: "", type: "check" };
const axis = (key: string, label: string): Value => ({ key, label, start: "Z", type: "choice", options: ["X", "Y", "Z"] });
const choice = (key: string, label: string, options: string[]): Value => ({ key, label, start: options[0], type: "choice", options });
const length = (key: string, label: string, start: string, when?: [string, string]): Value => ({ key, label, start, when });
const number = (key: string, label: string, start: string, when?: [string, string]): Value => ({ key, label, start, type: "number", when });
const points = (start: string): Value => ({ key: "points", label: "Points: x, y, z per line", start, type: "points" });
const levels = ["Position", "Tangent", "Curvature"];

export const SURFACES = ["offsetSurface", "boundary", "fill", "ruled", "constrained", "moveBoundary", "mutualTrim"] as const;
export const CURVES = ["helix", "spline", "projected", "bridging", "composite", "intersection", "trim", "isocline", "offsetCurve", "isoparametric", "editCurve", "routing"] as const;

export const TOOLS: Record<string, Tool> = {
  helix: {
    name: "Helix",
    values: [
      axis("axis", "Axis"),
      length("x", "Start center X", "0"),
      length("y", "Start center Y", "0"),
      length("z", "Start center Z", "0"),
      choice("by", "Defined by", ["Turns", "Pitch"]),
      number("turns", "Turns", "5", ["by", "Turns"]),
      length("pitch", "Pitch", "5", ["by", "Pitch"]),
      length("radius", "Start radius", "10"),
      length("end", "End radius", "10"),
      length("height", "Height", "30"),
      { key: "clockwise", label: "Clockwise", start: "", type: "check" },
    ],
  },
  spline: { name: "3D fit spline", values: [points("0, 0, 0\n10, 10, 5\n20, 0, 10"), { key: "closed", label: "Closed", start: "", type: "check" }] },
  projected: {
    name: "Projected curve",
    picks: [{ pick: "Sketch", take: "whole" }, { pick: "Second sketch, or a face", take: "face" }],
    values: [choice("type", "Type", ["Two sketches", "Curve to face"])],
  },
  bridging: {
    name: "Bridging curve",
    picks: [{ pick: "First curve or edge", take: "edge" }, { pick: "Second curve or edge", take: "edge" }],
    values: [choice("start", "Start continuity", levels), choice("finish", "End continuity", levels), number("magnitude", "Magnitude", "1")],
    note: "Joins the two closest ends.",
  },
  composite: { name: "Composite curve", picks: [{ pick: "Curves and edges, touching", take: "edge", many: true }] },
  intersection: { name: "Intersection curve", picks: [{ pick: "First faces", take: "face", many: true }, { pick: "Second faces", take: "face", many: true }] },
  trim: {
    name: "Trim curve",
    picks: [{ pick: "Curve or edge", take: "edge" }],
    values: [number("position", "Position (%)", "50"), { key: "flip", label: "Keep the other side", start: "", type: "check" }],
  },
  isocline: {
    name: "Isocline",
    picks: [{ pick: "Faces", take: "face", many: true }],
    values: [axis("direction", "Direction"), number("angle", "Angle (°)", "45")],
    note: "Where the faces make this angle with the direction.",
  },
  offsetCurve: {
    name: "Offset curve",
    picks: [{ pick: "Curve or edge", take: "edge" }, { pick: "On face", take: "face" }],
    values: [length("distance", "Distance", "5"), flip],
  },
  isoparametric: {
    name: "Isoparametric curve",
    picks: [{ pick: "Face", take: "face" }],
    values: [choice("direction", "Direction", ["U", "V"]), number("position", "Position (%)", "50"), number("count", "Instances", "1")],
  },
  editCurve: {
    name: "Edit curve",
    picks: [{ pick: "Curve or edge", take: "edge" }],
    values: [number("degree", "Degree (0 keeps it)", "0"), number("point", "Control point", "2"), length("x", "Move X", "0"), length("y", "Move Y", "0"), length("z", "Move Z", "0")],
  },
  routing: { name: "Routing curve", values: [points("0, 0, 0\n20, 0, 0\n20, 20, 0\n20, 20, 15"), length("radius", "Bend radius", "3")] },
  offsetSurface: { name: "Offset surface", picks: [{ pick: "Faces or surfaces", take: "face", many: true }], values: [length("distance", "Distance", "5"), flip] },
  boundary: {
    name: "Boundary surface",
    picks: [{ pick: "First direction curves", take: "edge", many: true }, { pick: "Second direction curves", take: "edge", many: true, optional: true }],
    values: [choice("continuity", "Continuity", levels)],
  },
  fill: {
    name: "Fill",
    picks: [{ pick: "Boundary curves and edges", take: "edge", many: true }, { pick: "Guides", take: "edge", many: true, optional: true }],
    values: [choice("continuity", "Continuity", levels)],
  },
  ruled: {
    name: "Ruled surface",
    picks: [{ pick: "Edges or a curve", take: "edge", many: true }],
    values: [
      choice("type", "Type", ["Normal", "Tangent", "Aligned with vector", "Angle from vector"]),
      length("distance", "Distance", "10"),
      axis("direction", "Vector"),
      number("angle", "Angle (°)", "15", ["type", "Angle from vector"]),
      flip,
    ],
  },
  constrained: { name: "Constrained surface", values: [points("0, 0, 0\n20, 0, 0\n20, 20, 0\n0, 20, 0\n10, 10, 6"), length("tolerance", "Tolerance", "0.1")] },
  moveBoundary: {
    name: "Move boundary",
    picks: [{ pick: "Edge of a surface", take: "edge" }],
    values: [choice("operation", "Operation", ["Extend", "Trim"]), length("distance", "Distance", "5"), choice("extension", "Extension", ["Linear", "Natural"])],
  },
  mutualTrim: {
    name: "Mutual trim",
    picks: [{ pick: "First surface", take: "whole" }, { pick: "Second surface", take: "whole" }],
    values: [choice("first", "Keep of the first", ["Back", "Front"]), choice("second", "Keep of the second", ["Back", "Front"])],
  },
};

export const blankBody = (tool: string): Body => ({
  id: "",
  name: "",
  tool,
  picks: (TOOLS[tool].picks ?? []).map(() => []),
  values: Object.fromEntries((TOOLS[tool].values ?? []).map((v) => [v.key, v.start])),
});

export const complete = (body: Body) => (TOOLS[body.tool].picks ?? []).every((p, i) => p.optional || body.picks[i]?.length);

const same = (a: Source, b: Source) => a.of === b.of && !!a.face === !!b.face && (!a.at === !b.at) && (!a.at || a.at.every((v, i) => Math.abs(v - b.at![i]) < 1e-2));

/** The body with a pick added to a field, or taken out if it was there. */
export function picking(body: Body, field: number, source: Source): Body {
  const spec = TOOLS[body.tool].picks![field];
  const picks = body.picks.map((list, i) => {
    if (i !== field) return list;
    if (list.some((s) => same(s, source))) return list.filter((s) => !same(s, source));
    return spec.many ? [...list, source] : [source];
  });
  return { ...body, picks };
}
