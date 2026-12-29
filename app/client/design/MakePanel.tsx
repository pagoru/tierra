/** The dialog of extrude, revolve, sweep, loft, thicken, enclose and rib, after Onshape's. */
import type { ReactNode } from "react";
import type { Op, Part, Sketch } from "../api";
import { icons } from "../icons";
import { Choice, Field, Length } from "../ui";
import { KINDS, type Setup, type Slot } from "./make";

const OPS: [Op, string][] = [["new", "New"], ["add", "Add"], ["remove", "Remove"], ["intersect", "Intersect"]];
const ENDS = [["blind", "Blind"], ["next", "Up to next"], ["face", "Up to face"], ["part", "Up to part"], ["vertex", "Up to vertex"], ["through", "Through all"]] as const;
const TURNS = [["full", "Full"], ["blind", "Blind"], ["next", "Up to next"], ["face", "Up to face"], ["part", "Up to part"], ["vertex", "Up to vertex"]] as const;
const LEAVES = [["none", "None"], ["normal", "Normal to profile"], ["tangent", "Tangent to profile"], ["along", "Along direction"]] as const;

type Props = {
  setup: Setup;
  set: (change: Partial<Setup>) => void;
  rows: string[];
  onDrop: (row: number) => void;
  parts: Part[];
  surfaces: string[];
  sketches: Sketch[];
  hits: string[];
  scope: string[];
  reverse: boolean;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};

export function MakePanel({ setup: s, set, rows, onDrop, parts, surfaces, sketches, hits, scope, reverse, error, ready, onAccept, onCancel }: Props) {
  const check = (label: string, value: boolean, change: (value: boolean) => Partial<Setup>) => (
    <label className="check"><input type="checkbox" checked={value} onChange={(e) => set(change(e.target.checked))} />{label}</label>
  );
  const length = (label: string, value: string, change: (value: string) => Partial<Setup>) => <Length label={label} value={value} onCommit={(v) => set(change(v))} />;
  const number = (label: string, value: string, change: (value: string) => Partial<Setup>) => <Field label={label} value={value} onCommit={(v) => set(change(v))} />;
  const seg = <T extends string>(label: string, value: T, options: readonly (readonly [T, string])[], change: (value: T) => Partial<Setup>) => (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([id, name]) => <button key={id} aria-pressed={value === id} onClick={() => set(change(id))}>{name}</button>)}
    </div>
  );
  /** A box that takes the next clicks in the view while it is the lit one. */
  const slot = (id: Slot, label: string, picked: ReactNode, hint: string) => (
    <div className={s.slot === id ? "slot on" : "slot"}>
      <button className="name" aria-pressed={s.slot === id} onClick={() => set({ slot: id })}>{label}</button>
      {picked || <p className="dim">{hint}</p>}
    </div>
  );
  const chosen = (name: string, drop: () => void) => (
    <div className="item on picked" key={name}>
      <span className="grow cut">{name}</span>
      <button title="Remove" aria-label={`Remove ${name}`} onClick={drop}>{icons.close}</button>
    </div>
  );
  const many = (label: string, all: { id: string; name: string }[], value: string[], change: (value: string[]) => Partial<Setup>) =>
    all.length > 0 && (
      <fieldset>
        <legend>{label}</legend>
        {all.map((a) => <div key={a.id}>{check(a.name, value.includes(a.id), (on) => change(on ? [...value, a.id] : value.filter((v) => v !== a.id)))}</div>)}
      </fieldset>
    );
  const partName = (id?: string) => parts.find((p) => p.id === id)?.name ?? "a part";

  const lines = sketches.flatMap((k) => k.entities.filter((e) => e.t === "line").map((e, i) => [`line:${k.id}:${e.id}`, `${k.name}: line ${i + 1}${e.cons ? " (construction)" : ""}`] as const));
  const axes = [["x", "X axis"], ["y", "Y axis"], ["z", "Z axis"], ...lines, ["edge", "Edge of a part"]] as const;
  const axis = (id: "axis" | "direction" | "lock" | "along", slotId: Slot, label: string) => (
    <>
      <Choice label={label} value={s[id]} options={axes} onChange={(v) => set({ [id]: v, slot: v === "edge" ? slotId : "profile" })} />
      {s[id] === "edge" && slot(slotId, "Edge", s.edges[id]?.[0] && chosen(`Edge of ${partName(s.edges[id]![0].part)}`, () => set({ edges: { ...s.edges, [id]: [] } })), "Click a straight edge.")}
    </>
  );
  const path = (label: string) => (
    <>
      <Choice label={label} value={s.path} options={[["", "Pick…"], ...sketches.map((k) => [k.id, k.name] as const), ["edge", "Edges of a part"]]} onChange={(v) => set({ path: v, slot: v === "edge" ? "path" : "profile" })} />
      {s.path === "edge" && slot("path", "Path edges", s.edges.path?.length ? s.edges.path.map((_, i) => chosen(`Edge ${i + 1}`, () => set({ edges: { ...s.edges, path: s.edges.path!.filter((_, k) => k !== i) } }))) : null, "Click the edges in order.")}
    </>
  );
  const target = (end: string) => {
    if (end === "face") return slot("target", "Face to stop at", s.face && chosen(`Face of ${partName(s.face.part)}`, () => set({ face: undefined })), "Click a flat face.");
    if (end === "vertex") return slot("target", "Vertex to stop at", s.vertex && chosen(`Vertex of ${partName(s.vertex.part)}`, () => set({ vertex: undefined })), "Click an edge near the corner.");
    if (end === "part") return slot("target", "Part to stop at", s.target && chosen(partName(s.target), () => set({ target: undefined })), "Click the part.");
    return null;
  };
  const profiles = (label: string, hint: string) =>
    slot("profile", label, rows.length ? rows.map((name, i) => <div className="item on picked" key={i}><span className="grow cut">{name}</span><button title="Remove" aria-label={`Remove ${name}`} onClick={() => onDrop(i)}>{icons.close}</button></div>) : null, hint);

  const shaped = s.kind === "extrude" || s.kind === "revolve" || s.kind === "sweep" || s.kind === "loft";
  const surface = shaped && s.make === "surface";
  const ended = s.kind === "extrude" ? s.end : s.turn;
  const upTo = ["next", "face", "part", "vertex"].includes(ended);
  return (
    <>
      <h2>{KINDS[s.kind]}</h2>
      {shaped && seg("Creation type", s.make, [["solid", "Solid"], ["surface", "Surface"], ["thin", "Thin"]], (make) => ({ make }))}
      {shaped && profiles(s.kind === "loft" ? "Profiles, in order" : "Faces and sketch regions", "Click a region of a sketch or a flat face.")}
      {s.kind === "thicken" && profiles("Faces to thicken", "Click flat faces.")}
      {s.kind === "thicken" && many("Surfaces", parts.filter((p) => surfaces.includes(p.id)), s.parts, (v) => ({ parts: v }))}
      {s.kind === "enclose" && profiles("Faces (their whole planes)", "Click flat faces.")}
      {s.kind === "enclose" && many("Planes", [{ id: "top", name: "Top plane" }, { id: "front", name: "Front plane" }, { id: "right", name: "Right plane" }, ...sketches.map((k) => ({ id: k.id, name: `Plane of ${k.name}` }))], s.planes, (v) => ({ planes: v }))}
      {s.kind === "enclose" && many("Parts", parts.filter((p) => p.id !== s.edit?.part), s.parts, (v) => ({ parts: v }))}
      {s.kind === "rib" && path("Sketch profile")}
      {s.kind === "rib" && many("Parts", parts, s.parts, (v) => ({ parts: v }))}

      {!surface && s.kind !== "rib" && seg("Operation", s.op, OPS, (op) => ({ op }))}
      {!surface && s.kind === "rib" && check("Merge ribs with part", s.op === "add", (on) => ({ op: on ? "add" : "new" }))}
      {!surface && s.op !== "new" && s.kind !== "rib" && !s.edit && (
        <fieldset>
          <legend>Merge scope</legend>
          {check("Merge with all", s.all, (all) => ({ all, scope: undefined }))}
          {parts.map((p) => (
            <label className="check" key={p.id}>
              <input type="checkbox" checked={scope.includes(p.id)} disabled={!hits.includes(p.id)} onChange={() => set({ all: false, scope: scope.includes(p.id) ? scope.filter((x) => x !== p.id) : [...scope, p.id] })} />
              {p.name}
            </label>
          ))}
        </fieldset>
      )}

      {shaped && s.make === "thin" && (
        <>
          <Choice label="Thin wall" value={s.wall} options={[["one", "One side"], ["two", "Two sides"], ["mid", "Mid-plane"]]} onChange={(wall) => set({ wall })} />
          {length("Thickness 1", s.wall1, (wall1) => ({ wall1 }))}
          {s.wall === "two" && length("Thickness 2", s.wall2, (wall2) => ({ wall2 }))}
          {s.wall === "one" && check("Flip wall side", s.wallFlip, (wallFlip) => ({ wallFlip }))}
        </>
      )}

      {s.kind === "extrude" && (
        <>
          <Choice label="End type" value={s.end} options={ENDS} onChange={(end) => set({ end, slot: end === "face" || end === "part" || end === "vertex" ? "target" : "profile" })} />
          {target(s.end)}
          {s.end === "blind" && length("Depth", s.depth, (depth) => ({ depth }))}
          {upTo && length("End offset", s.endOffset, (endOffset) => ({ endOffset }))}
          {check("Opposite direction", reverse, (reverse) => ({ reverse }))}
          {!upTo && check("Symmetric", s.symmetric, (symmetric) => ({ symmetric }))}
          {check("Direction", s.directionOn, (directionOn) => ({ directionOn }))}
          {s.directionOn && axis("direction", "direction", "Along")}
          {check("Starting offset", s.startOn, (startOn) => ({ startOn }))}
          {s.startOn && length("Offset", s.startOffset, (startOffset) => ({ startOffset }))}
          {!surface && check("Draft", s.draftOn, (draftOn) => ({ draftOn }))}
          {!surface && s.draftOn && number("Angle (°)", s.draft, (draft) => ({ draft }))}
          {!surface && s.draftOn && check("Draft outward", s.draftOut, (draftOut) => ({ draftOut }))}
          {!s.symmetric && check("Second end position", s.second, (second) => ({ second }))}
          {!s.symmetric && s.second && check("Second end through all", s.secondThrough, (secondThrough) => ({ secondThrough }))}
          {!s.symmetric && s.second && !s.secondThrough && length("Second depth", s.secondDepth, (secondDepth) => ({ secondDepth }))}
        </>
      )}

      {s.kind === "revolve" && (
        <>
          {axis("axis", "axis", "Revolve axis")}
          <Choice label="Revolve type" value={s.turn} options={TURNS} onChange={(turn) => set({ turn, slot: turn === "face" || turn === "part" || turn === "vertex" ? "target" : "profile" })} />
          {target(s.turn)}
          {s.turn === "blind" && number("Angle (°)", s.angle, (angle) => ({ angle }))}
          {upTo && number("Offset (°)", s.endOffset, (endOffset) => ({ endOffset }))}
          {s.turn !== "full" && check("Opposite direction", reverse, (reverse) => ({ reverse }))}
          {s.turn === "blind" && check("Symmetric", s.symmetric, (symmetric) => ({ symmetric }))}
          {s.turn !== "full" && !s.symmetric && check("Second end position", s.second, (second) => ({ second }))}
          {s.turn !== "full" && !s.symmetric && s.second && number("Second angle (°)", s.secondAngle, (secondAngle) => ({ secondAngle }))}
        </>
      )}

      {s.kind === "sweep" && (
        <>
          {path("Sweep path")}
          <Choice label="Profile control" value={s.control} options={[["none", "None"], ["keep", "Keep profile orientation"], ["faces", "Lock profile faces"], ["direction", "Lock profile direction"]]} onChange={(control) => set({ control, slot: control === "faces" ? "control" : "profile" })} />
          {s.control === "faces" && slot("control", "Face to lock to", s.controlFace && chosen(`Face of ${partName(s.controlFace.part)}`, () => set({ controlFace: undefined })), "Click a face along the path.")}
          {s.control === "direction" && axis("lock", "control", "Lock direction")}
          <Choice label="Twist" value={s.twist} options={[["none", "None"], ["turns", "Turns"], ["angle", "Angle"], ["pitch", "Pitch"]]} onChange={(twist) => set({ twist, twistValue: twist === "angle" ? "180" : twist === "pitch" ? "20" : "1" })} />
          {s.twist === "turns" && number("Turns", s.twistValue, (twistValue) => ({ twistValue }))}
          {s.twist === "angle" && number("Angle (°)", s.twistValue, (twistValue) => ({ twistValue }))}
          {s.twist === "pitch" && length("Pitch", s.twistValue, (twistValue) => ({ twistValue }))}
          {check("End scale", s.scaleOn, (scaleOn) => ({ scaleOn }))}
          {s.scaleOn && number("Scale", s.scale, (scale) => ({ scale }))}
          {check("Opposite direction", reverse, (reverse) => ({ reverse }))}
          {check("Extend to full path", s.full, (full) => ({ full }))}
        </>
      )}

      {s.kind === "loft" && (
        <>
          <Choice label="Start condition" value={s.startLeave} options={LEAVES} onChange={(startLeave) => set({ startLeave })} />
          {s.startLeave !== "none" && number("Start magnitude", s.startMagnitude, (startMagnitude) => ({ startMagnitude }))}
          <Choice label="End condition" value={s.endLeave} options={LEAVES} onChange={(endLeave) => set({ endLeave })} />
          {s.endLeave !== "none" && number("End magnitude", s.endMagnitude, (endMagnitude) => ({ endMagnitude }))}
          {(s.startLeave === "along" || s.endLeave === "along") && axis("along", "along", "Direction")}
          {check("Path", s.pathOn, (pathOn) => ({ pathOn }))}
          {s.pathOn && path("Centerline")}
          {check("Connections", s.connect, (connect) => ({ connect }))}
          {s.connect && number("Pairing turn (°)", s.connectTurn, (connectTurn) => ({ connectTurn }))}
        </>
      )}

      {s.kind === "thicken" && (
        <>
          {check("Mid plane", s.mid, (mid) => ({ mid }))}
          {length(s.mid ? "Thickness" : "Thickness 1", s.thickness, (thickness) => ({ thickness }))}
          {!s.mid && length("Thickness 2", s.thickness2, (thickness2) => ({ thickness2 }))}
          {!s.mid && check("Opposite direction", reverse, (reverse) => ({ reverse }))}
        </>
      )}

      {s.kind === "rib" && (
        <>
          {length("Thickness", s.thickness, (thickness) => ({ thickness }))}
          {seg("Extrusion direction", s.normal ? "normal" : "parallel", [["parallel", "In the sketch plane"], ["normal", "Normal to it"]], (v) => ({ normal: v === "normal" }))}
          {check("Opposite direction", reverse, (reverse) => ({ reverse }))}
          {check("Draft", s.draftOn, (draftOn) => ({ draftOn }))}
          {s.draftOn && number("Angle (°)", s.draft, (draft) => ({ draft }))}
          {check("Extend profiles up to part", s.extend, (extend) => ({ extend }))}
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
