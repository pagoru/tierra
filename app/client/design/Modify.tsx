/** A tool of the feature bar being set up: what was picked for it, and its options. */
import type { Edges, FaceAt, Feature, Point } from "../api";
import { icons } from "../icons";
import { Choice, Diameter, Length } from "../ui";

export type Tool = "hole" | "thread" | "fillet" | "chamfer" | "shell" | "blend" | "draft" | "move" | "del" | "replace" | "modfil";

/** A picked face. `face` is its place in the mesh, to take it off again. */
export type Picked = FaceAt & { face?: number };

export type Kind = Extract<Feature, { kind: "hole" | "holes" | "thread" | "fillet" | "chamfer" | "shell" | "blend" | "draft" | "moveFace" | "deleteFace" | "replaceFace" | "modifyFillet" }>;
const KINDS = ["hole", "holes", "thread", "fillet", "chamfer", "shell", "blend", "draft", "moveFace", "deleteFace", "replaceFace", "modifyFillet"];
export const plain = (f: Feature): f is Kind => KINDS.includes(f.kind);

/** A place for picked faces. `one` holds a single one, and `round` says whether it can be curved. */
type Slot = { name: string; one?: boolean; round?: "only" | "no" };
type Spec = { name: string; slots: Slot[]; help: string; start: () => Kind };

const HOLE: Extract<Feature, { kind: "holes" }> = {
  kind: "holes", sketch: "", points: [], hole: "drilled", style: "simple", size: "M3", fit: "normal", diameter: "5", end: "through", depth: "10", tip: "drill",
  cbDiameter: "8", cbDepth: "3", csDiameter: "9", allowance: "0.2",
};
const NONE: FaceAt = { normal: [0, 0, 0], offset: 0, at: [0, 0, 0] };

export const TOOLS: Record<Tool, Spec> = {
  hole: { name: "Hole", slots: [], help: "Click points of a sketch, or a sketch in the list to take all of them.", start: () => HOLE },
  thread: { name: "External thread", slots: [{ name: "Shaft", one: true, round: "only" }], help: "Click the outside of a round shaft.", start: () => ({ kind: "thread", face: NONE, pitch: "1.5", length: "10", chamfer: true, undercut: false, allowance: "0.2" }) },
  fillet: { name: "Fillet", slots: [{ name: "Faces" }], help: "Click edges or faces in the view.", start: () => ({ kind: "fillet", edges: "all", radius: "2" }) },
  chamfer: { name: "Chamfer", slots: [{ name: "Faces" }], help: "Click edges or faces in the view.", start: () => ({ kind: "chamfer", edges: "all", size: "1" }) },
  shell: { name: "Shell", slots: [{ name: "Faces to open" }], help: "Click the faces to open.", start: () => ({ kind: "shell", open: "top", thickness: "2" }) },
  blend: { name: "Face blend", slots: [{ name: "First faces" }, { name: "Second faces" }], help: "Click faces on one side, then the faces they meet.", start: () => ({ kind: "blend", first: [], second: [], radius: "2" }) },
  draft: { name: "Draft", slots: [{ name: "Neutral face", one: true, round: "no" }, { name: "Faces to draft" }], help: "Click the face that stays, then the faces to tilt.", start: () => ({ kind: "draft", neutral: NONE, faces: [], angle: "3", flip: false }) },
  move: { name: "Move face", slots: [{ name: "Faces" }], help: "Click faces. To move a whole boss, pick its wall and its top.", start: () => ({ kind: "moveFace", faces: [], distance: "2" }) },
  del: { name: "Delete face", slots: [{ name: "Faces" }], help: "Click the faces of a fillet, a boss or a hole. Their neighbors close the gap.", start: () => ({ kind: "deleteFace", faces: [] }) },
  replace: { name: "Replace face", slots: [{ name: "Faces to replace", round: "no" }, { name: "Replace with", one: true, round: "no" }], help: "Click flat faces, then a parallel face to put them on.", start: () => ({ kind: "replaceFace", faces: [], with: NONE, offset: "0" }) },
  modfil: { name: "Modify fillet", slots: [{ name: "Fillet faces", round: "only" }], help: "Click rounded faces.", start: () => ({ kind: "modifyFillet", faces: [], radius: "4" }) },
};

export const TOOL_OF: Record<Kind["kind"], Tool> = {
  hole: "hole", holes: "hole", thread: "thread", fillet: "fillet", chamfer: "chamfer", shell: "shell",
  blend: "blend", draft: "draft", moveFace: "move", deleteFace: "del", replaceFace: "replace", modifyFillet: "modfil",
};

export type Modify = {
  tool: Tool;
  /** Set by the first pick, or the part that was selected. */
  part?: string;
  /** The options, as the feature will have them. */
  options: Kind;
  /** The slot that the next click fills. */
  field: number;
  slots: [Picked[], Picked[]];
  /** Picked edges of a fillet or chamfer. */
  points: Point[];
  /** A group of edges, instead of picked ones. */
  group: Edges | "picked";
  /** Sketch points for holes, all of one sketch. */
  sketch?: string;
  ids: number[];
};

const bare = (faces: Picked[]): FaceAt[] => faces.map(({ normal, offset, at }) => ({ normal, offset, at }));

/** What it adds to the part, once it has all it needs. */
export function featureOf(m: Modify): Feature | undefined {
  if (!m.part) return undefined;
  const o = m.options;
  const [first, second] = [bare(m.slots[0]), bare(m.slots[1])];
  switch (o.kind) {
    case "holes": return m.sketch && m.ids.length ? { ...o, sketch: m.sketch, points: m.ids } : undefined;
    case "thread": return first.length ? { ...o, face: first[0] } : undefined;
    case "fillet": case "chamfer": {
      if (m.group !== "picked") return { ...o, edges: m.group };
      return m.points.length || first.length ? { ...o, edges: "all", points: m.points, faces: first } : undefined;
    }
    case "shell": return first.length || o.closed ? { ...o, faces: first } : undefined;
    case "blend": return first.length && second.length ? { ...o, first, second } : undefined;
    case "draft": return first.length && second.length ? { ...o, neutral: first[0], faces: second } : undefined;
    case "replaceFace": return first.length && second.length ? { ...o, faces: first, with: second[0] } : undefined;
    case "moveFace": case "deleteFace": case "modifyFillet": return first.length ? { ...o, faces: first } : undefined;
    default: return undefined;
  }
}

const Check = ({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) => (
  <label className="check"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />{label}</label>
);
const names = <T extends string>(...all: T[]) => all.map((v) => [v, v[0].toUpperCase() + v.slice(1)] as const);
const SIZES = ["M2", "M2.5", "M3", "M4", "M5", "M6", "M8"].map((s) => [s, s] as const);
const GROUPS: [Modify["group"], string][] = [["picked", "Picked"], ["vertical", "All vertical"], ["top", "All top"], ["bottom", "All bottom"], ["all", "All"]];

/** The sizes and choices of a feature, for a new one and for one that is there. */
export function Options({ feature: f, set }: { feature: Kind; set: (feature: Kind) => void }) {
  switch (f.kind) {
    case "hole":
      return (
        <>
          <Diameter value={f.diameter} onCommit={(diameter) => set({ ...f, diameter })} />
          <Length label="Center X" value={f.x} onCommit={(x) => set({ ...f, x })} />
          <Length label="Center Y" value={f.y} onCommit={(y) => set({ ...f, y })} />
        </>
      );
    case "holes":
      return (
        <>
          <Choice label="Type" value={f.hole} options={names("drilled", "clearance", "tapped", "insert")} onChange={(hole) => set({ ...f, hole })} />
          {f.hole === "drilled" ? <Diameter value={f.diameter} onCommit={(diameter) => set({ ...f, diameter })} /> : <Choice label="Screw size" value={f.size} options={SIZES} onChange={(size) => set({ ...f, size })} />}
          {f.hole === "clearance" && <Choice label="Fit" value={f.fit} options={names("close", "normal", "loose")} onChange={(fit) => set({ ...f, fit })} />}
          <Choice label="Style" value={f.style} options={names("simple", "counterbore", "countersink")} onChange={(style) => set({ ...f, style })} />
          {f.style === "counterbore" && <Length label="Bore diameter" value={f.cbDiameter} onCommit={(cbDiameter) => set({ ...f, cbDiameter })} />}
          {f.style === "counterbore" && <Length label="Bore depth" value={f.cbDepth} onCommit={(cbDepth) => set({ ...f, cbDepth })} />}
          {f.style === "countersink" && <Length label="Sink diameter" value={f.csDiameter} onCommit={(csDiameter) => set({ ...f, csDiameter })} />}
          <Choice label="End" value={f.end} options={[["blind", "Blind"], ["through", "Through all"], ["next", "Up to next"]]} onChange={(end) => set({ ...f, end })} />
          {f.end === "blind" && <Length label="Depth" value={f.depth} onCommit={(depth) => set({ ...f, depth })} />}
          {f.end === "blind" && <Choice label="Tip" value={f.tip} options={[["drill", "118°"], ["flat", "Flat"]]} onChange={(tip) => set({ ...f, tip })} />}
          {f.hole !== "insert" && <Length label="Print allowance" value={f.allowance} onCommit={(allowance) => set({ ...f, allowance })} />}
        </>
      );
    case "thread":
      return (
        <>
          <Length label="Pitch" value={f.pitch} onCommit={(pitch) => set({ ...f, pitch })} />
          <Check label="Whole face" value={!f.length} onChange={(all) => set({ ...f, length: all ? "" : "10" })} />
          {f.length && <Length label="Length" value={f.length} onCommit={(length) => set({ ...f, length })} />}
          <Check label="End chamfer" value={!!f.chamfer} onChange={(chamfer) => set({ ...f, chamfer })} />
          <Check label="Undercut" value={!!f.undercut} onChange={(undercut) => set({ ...f, undercut })} />
          <Length label="Print allowance" value={f.allowance} onCommit={(allowance) => set({ ...f, allowance })} />
        </>
      );
    case "fillet": return <Length label="Radius" value={f.radius} onCommit={(radius) => set({ ...f, radius })} />;
    case "chamfer": return <Length label="Size" value={f.size} onCommit={(size) => set({ ...f, size })} />;
    case "shell":
      return (
        <>
          <Length label="Wall thickness" value={f.thickness} onCommit={(thickness) => set({ ...f, thickness })} />
          <Choice label="Wall" value={f.outward ? "outward" : "inward"} options={names("inward", "outward")} onChange={(wall) => set({ ...f, outward: wall === "outward" })} />
        </>
      );
    case "blend": case "modifyFillet": return <Length label="Radius" value={f.radius} onCommit={(radius) => set({ ...f, radius })} />;
    case "draft":
      return (
        <>
          <label className="field"><span>Angle (°)</span><input key={f.angle} defaultValue={f.angle} onBlur={(e) => e.target.value.trim() !== f.angle && set({ ...f, angle: e.target.value.trim() })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></label>
          <Check label="Opposite direction" value={!!f.flip} onChange={(flip) => set({ ...f, flip })} />
        </>
      );
    case "moveFace":
      return (
        <>
          <Choice label="Move" value={f.by ? "translate" : "offset"} options={names("offset", "translate")} onChange={(mode) => set({ ...f, by: mode === "translate" ? ["5", "0", "0"] : undefined })} />
          {f.by
            ? (["X", "Y", "Z"] as const).map((axis, i) => <Length key={axis} label={axis} value={f.by![i]} onCommit={(v) => set({ ...f, by: f.by!.map((old, k) => (k === i ? v : old)) as [string, string, string] })} />)
            : <Length label="Distance" value={f.distance} onCommit={(distance) => set({ ...f, distance })} />}
        </>
      );
    case "replaceFace": return <Length label="Offset" value={f.offset} onCommit={(offset) => set({ ...f, offset })} />;
    case "deleteFace": return null;
  }
}

type Props = {
  modify: Modify;
  partName?: string;
  sketchName?: string;
  set: (change: Partial<Modify>) => void;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};

export function ModifyPanel({ modify: m, partName, sketchName, set, error, ready, onAccept, onCancel }: Props) {
  const spec = TOOLS[m.tool];
  const round = m.tool === "fillet" || m.tool === "chamfer";
  const row = (name: string, drop: () => void) => (
    <div className="item on picked" key={name}>
      <span className="grow cut">{name}</span>
      <button title="Remove" aria-label={`Remove ${name}`} onClick={drop}>{icons.close}</button>
    </div>
  );
  const drop = (slot: number, i: number) => set({ slots: m.slots.map((s, k) => (k === slot ? s.filter((_, n) => n !== i) : s)) as Modify["slots"], field: slot });
  return (
    <>
      <h2>{spec.name}</h2>
      {partName && <p className="dim">On {partName}</p>}
      <p className="dim">{spec.help}</p>
      {round && <Choice label="Edges" value={m.group} options={GROUPS} onChange={(group) => set({ group })} />}
      {round && m.group === "picked" && m.points.map((_, i) => row(`Edge ${i + 1}`, () => set({ points: m.points.filter((_, k) => k !== i) })))}
      {m.tool === "hole" && m.ids.map((id, i) => row(`${sketchName} point ${i + 1}`, () => set({ ids: m.ids.filter((v) => v !== id) })))}
      {(!round || m.group === "picked") && spec.slots.map((slot, k) => (
        <div key={slot.name}>
          {spec.slots.length > 1 && <button className={m.field === k ? "item on grow" : "item grow"} onClick={() => set({ field: k })}>{slot.name}</button>}
          {m.slots[k].map((_, i) => row(spec.slots.length > 1 ? `${slot.name}: face ${i + 1}` : `Face ${i + 1}`, () => drop(k, i)))}
        </div>
      ))}
      {m.options.kind === "shell" && !m.slots[0].length && <Check label="Hollow with no opening" value={!!m.options.closed} onChange={(closed) => set({ options: { ...(m.options as Extract<Kind, { kind: "shell" }>), closed } })} />}
      <Options feature={m.options} set={(options) => set({ options })} />
      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready} onClick={onAccept}>Accept</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}
