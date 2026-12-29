/** A hole, fillet, chamfer or shell being set up: what was picked for it, and its sizes. */
import type { Edges, FaceAt, Feature, Point } from "../api";
import { icons } from "../icons";
import { Choice, Diameter, Length } from "../ui";

export type Tool = "hole" | "fillet" | "chamfer" | "shell";
export type Modify = {
  tool: Tool;
  /** Set by the first pick, or the part that was selected. */
  part?: string;
  points: Point[];
  faces: FaceAt[];
  /** A group of edges, instead of picked ones. */
  group: Edges | "picked";
  size: string;
  x: string;
  y: string;
};

export const TOOLS: Record<Tool, { name: string; size: string }> = {
  hole: { name: "Hole", size: "5" },
  fillet: { name: "Fillet", size: "2" },
  chamfer: { name: "Chamfer", size: "1" },
  shell: { name: "Shell", size: "2" },
};

/** What it adds to the part, once it has all it needs. */
export function featureOf(m: Modify): Feature | undefined {
  if (!m.part) return undefined;
  if (m.tool === "hole") return { kind: "hole", x: m.x, y: m.y, diameter: m.size };
  if (m.tool === "shell") return m.faces.length ? { kind: "shell", open: "top", thickness: m.size, faces: m.faces } : undefined;
  const picked = m.group === "picked";
  if (picked && !m.points.length && !m.faces.length) return undefined;
  const what = picked ? { edges: "all" as const, points: m.points, faces: m.faces } : { edges: m.group as Edges };
  return m.tool === "fillet" ? { kind: "fillet", radius: m.size, ...what } : { kind: "chamfer", size: m.size, ...what };
}

const GROUPS: [Modify["group"], string][] = [["picked", "Picked"], ["vertical", "All vertical"], ["top", "All top"], ["bottom", "All bottom"], ["all", "All"]];

type Props = {
  modify: Modify;
  partName?: string;
  set: (change: Partial<Modify>) => void;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};

export function ModifyPanel({ modify: m, partName, set, error, ready, onAccept, onCancel }: Props) {
  const round = m.tool === "fillet" || m.tool === "chamfer";
  const rows = [
    ...(round && m.group !== "picked" ? [] : m.points.map((_, i) => ({ name: `Edge ${i + 1}`, drop: () => set({ points: m.points.filter((_, k) => k !== i) }) }))),
    ...(m.tool === "hole" || (round && m.group !== "picked") ? [] : m.faces.map((_, i) => ({ name: `Face ${i + 1}`, drop: () => set({ faces: m.faces.filter((_, k) => k !== i) }) }))),
  ];
  return (
    <>
      <h2>{TOOLS[m.tool].name}</h2>
      {partName && <p className="dim">On {partName}</p>}
      {round && <Choice label="Edges" value={m.group} options={GROUPS} onChange={(group) => set({ group })} />}
      {rows.map((row) => (
        <div className="item on picked" key={row.name}>
          <span className="grow cut">{row.name}</span>
          <button title="Remove" aria-label={`Remove ${row.name}`} onClick={row.drop}>{icons.close}</button>
        </div>
      ))}
      {round && m.group === "picked" && <p className="dim">{rows.length ? "Click more edges or faces to add them." : "Click edges or faces in the view."}</p>}
      {m.tool === "shell" && <p className="dim">{rows.length ? "Click more faces to open them too." : "Click the faces to open."}</p>}
      {m.tool === "hole" && (
        <>
          <p className="dim">Click a top face to place it. It goes all the way through.</p>
          <Diameter value={m.size} onCommit={(size) => set({ size })} />
          <Length label="Center X" value={m.x} onCommit={(x) => set({ x })} />
          <Length label="Center Y" value={m.y} onCommit={(y) => set({ y })} />
        </>
      )}
      {m.tool === "fillet" && <Length label="Radius" value={m.size} onCommit={(size) => set({ size })} />}
      {m.tool === "chamfer" && <Length label="Size" value={m.size} onCommit={(size) => set({ size })} />}
      {m.tool === "shell" && <Length label="Wall thickness" value={m.size} onCommit={(size) => set({ size })} />}
      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready} onClick={onAccept}>Accept</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}
