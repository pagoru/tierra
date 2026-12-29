/** The extrude being set up: what it takes, what it does to which parts, and how far it goes. */
import type { Op, Part } from "../api";
import { icons } from "../icons";
import { Length } from "../ui";

export type Setup = {
  op: Op;
  /** Picked by hand. Until then, the one part that is touched. */
  scope?: string[];
  all: boolean;
  depth: string;
  /** Picked by hand. Until then, a cut from a face goes into its part. */
  reverse?: boolean;
  through: boolean;
};

const OPS: [Op, string][] = [["new", "New"], ["add", "Add"], ["remove", "Remove"], ["intersect", "Intersect"]];

type Props = {
  setup: Setup;
  set: (change: Partial<Setup>) => void;
  rows: string[];
  onDrop: (row: number) => void;
  parts: Part[];
  hits: string[];
  scope: string[];
  reverse: boolean;
  error: string;
  ready: boolean;
  onAccept: () => void;
  onCancel: () => void;
};

export function Extrude({ setup, set, rows, onDrop, parts, hits, scope, reverse, error, ready, onAccept, onCancel }: Props) {
  const toggle = (id: string) => set({ all: false, scope: scope.includes(id) ? scope.filter((x) => x !== id) : [...scope, id] });
  return (
    <>
      <h2>Extrude</h2>
      {rows.map((name, i) => (
        <div className="item on picked" key={i}>
          <span className="grow cut">{name}</span>
          <button title="Remove" aria-label={`Remove ${name}`} onClick={() => onDrop(i)}>{icons.close}</button>
        </div>
      ))}
      <p className="dim">{rows.length ? "Click more regions or faces to add them." : "Click a region of a sketch or a flat face."}</p>
      <div className="seg" role="group" aria-label="Operation">
        {OPS.map(([op, name]) => <button key={op} aria-pressed={setup.op === op} onClick={() => set({ op })}>{name}</button>)}
      </div>
      {setup.op !== "new" && (
        <fieldset>
          <legend>Merge scope</legend>
          <label className="check"><input type="checkbox" checked={setup.all} onChange={(e) => set({ all: e.target.checked, scope: undefined })} />Merge with all</label>
          {parts.map((p) => (
            <label className="check" key={p.id}>
              <input type="checkbox" checked={scope.includes(p.id)} disabled={!hits.includes(p.id)} onChange={() => toggle(p.id)} />
              {p.name}
            </label>
          ))}
        </fieldset>
      )}
      <label className="check"><input type="checkbox" checked={setup.through} onChange={(e) => set({ through: e.target.checked })} />Through all</label>
      {!setup.through && <Length label="Depth" value={setup.depth} onCommit={(depth) => set({ depth })} />}
      <label className="check"><input type="checkbox" checked={reverse} onChange={(e) => set({ reverse: e.target.checked })} />Opposite direction</label>
      {error && <p className="bad">{error}</p>}
      <div className="row">
        <button className="primary" disabled={!ready} onClick={onAccept}>Accept</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}
