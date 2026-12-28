/** Where the parts stand. Mates, the exploded view and the assembly line come later. */
import { useMemo, useState } from "react";
import type { Act } from "./App";
import type { Part, Snapshot } from "./api";
import { shownOf } from "./scene";
import { Field } from "./ui";
import { View3D } from "./View3D";

export function Assembly({ open, act }: { open: Snapshot; act: Act }) {
  const { parts } = open.document;
  const [picked, setPicked] = useState<string>();
  const shown = useMemo(() => shownOf(open.document, open.parts, undefined, picked), [open, picked]);
  const part = parts.find((p) => p.id === picked);
  const failure = open.parts.find((v) => v.id === picked)?.failure;
  const move = (axis: number, value: string) => {
    const at = [...part!.at] as Part["at"];
    at[axis] = value;
    void act({ do: "movePart", part: part!.id, at });
  };
  return (
    <>
      <aside className="side card">
        <h2>Parts</h2>
        {parts.map((p) => (
          <div key={p.id} className={p.id === picked ? "item on" : "item"}>
            <button className="grow" onClick={() => setPicked(p.id)}>
              <span className="swatch" style={{ background: p.color }} />
              <span className="cut">{p.name}</span>
            </button>
          </div>
        ))}
        {!parts.length && <p className="dim">No parts yet. Make one in the Design tab.</p>}
      </aside>
      <View3D shown={shown} onPick={setPicked} hint="Click a part to select it. Drag to orbit, right-drag to pan." />
      <aside className="side right card">
        {part ? (
          <>
            <h2 className="cut">Position of {part.name}</h2>
            {["X", "Y", "Z"].map((axis, i) => <Field key={part.id + axis} label={axis} unit="mm" value={part.at[i]} onCommit={(v) => move(i, v)} />)}
            {failure?.feature === null && <p className="bad">{failure.why}</p>}
          </>
        ) : <p className="dim">Select a part to place it.</p>}
        <p className="dim">Mates, the exploded view and the assembly line are not built yet.</p>
      </aside>
    </>
  );
}
