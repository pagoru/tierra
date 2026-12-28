/** Where the parts and their copies stand, and the movements of the scripts. Mates and the assembly line come later. */
import { useEffect, useMemo, useState } from "react";
import type { Act } from "./App";
import { api, type Motion, type Part, type Snapshot } from "./api";
import { icons } from "./icons";
import { shownOf } from "./scene";
import { useScripts } from "./Scripts";
import { Field } from "./ui";
import { View3D } from "./View3D";

export function Assembly({ open, act, onError }: { open: Snapshot; act: Act; onError: (why: string) => void }) {
  const { parts, copies = [] } = open.document;
  const [picked, setPicked] = useState<string>();
  const motions = useScripts("motion", open.id, open.position.hash);
  const [playing, setPlaying] = useState<{ file: string; motion: Motion }>();
  useEffect(() => setPlaying(undefined), [open]);
  const shown = useMemo(() => {
    const originals = shownOf(open.document, open.parts, undefined, picked);
    const more = open.copies.flatMap((c) => {
      const of = originals.find((s) => s.view.id === c.of);
      return of ? [{ ...of, view: { ...of.view, id: c.id, at: c.at }, on: c.id === picked }] : [];
    });
    return [...originals, ...more];
  }, [open, picked]);
  const copy = copies.find((c) => c.id === picked);
  const part = parts.find((p) => p.id === (copy?.of ?? picked));
  const view = open.parts.find((v) => v.id === part?.id);
  const at = copy?.at ?? part?.at;
  const move = (axis: number, value: string) => {
    const next = [...at!] as Part["at"];
    next[axis] = value;
    void act(copy ? { do: "moveCopy", copy: copy.id, at: next } : { do: "movePart", part: part!.id, at: next });
  };
  const addCopy = () => {
    // Beside the last one.
    const all = [view!.at, ...open.copies.filter((c) => c.of === part!.id).map((c) => c.at)];
    const x = Math.max(...all.map((p) => p[0])) + view!.size[0] + 5;
    void act({ do: "addCopy", part: part!.id, at: [String(Math.round(x * 100) / 100), String(view!.at[1]), String(view!.at[2])] });
  };
  const item = (id: string, name: string, color?: string) => (
    <div key={id} className={id === picked ? "item on" : "item"}>
      <button className="grow" onClick={() => setPicked(id)}>
        {color ? <span className="swatch" style={{ background: color }} /> : <span className="swatch" />}
        <span className="cut">{name}</span>
      </button>
    </div>
  );
  return (
    <>
      <aside className="side card">
        <h2>Parts</h2>
        {parts.map((p) => [
          item(p.id, p.name, p.color),
          ...copies.filter((c) => c.of === p.id).map((c, i) => item(c.id, `${p.name}, copy ${i + 1}`)),
        ])}
        {!parts.length && <p className="dim">No parts yet. Make one in the Design tab.</p>}
        {motions.length > 0 && <h2 className="next">Motions</h2>}
        {motions.map((m) => (
          <button
            key={m.file}
            aria-pressed={playing?.file === m.file}
            onClick={() => {
              if (playing?.file === m.file) return setPlaying(undefined);
              void api.scriptMotion(open.id, m.file).then((motion) => setPlaying({ file: m.file, motion }), (e) => onError(String(e)));
            }}
          >
            {playing?.file === m.file ? "Stop" : "Play"} {m.name}
          </button>
        ))}
      </aside>
      <View3D shown={shown} motion={playing?.motion} onPick={setPicked} hint="Click a part to select it. Drag to orbit, right-drag to pan." />
      <aside className="side right card">
        {part && at ? (
          <>
            <h2 className="cut">Position of {copy ? "a copy of " : ""}{part.name}</h2>
            {["X", "Y", "Z"].map((axis, i) => <Field key={picked + axis} label={axis} unit="mm" value={at[i]} onCommit={(v) => move(i, v)} />)}
            {view?.failure?.feature === null && <p className="bad">{view.failure.why}</p>}
            {view && <button onClick={addCopy}>{icons.plus}Add a copy</button>}
            {copy && <button className="danger" onClick={() => (setPicked(part.id), void act({ do: "removeCopy", copy: copy.id }))}>Delete copy</button>}
          </>
        ) : <p className="dim">Select a part to place it.</p>}
        <p className="dim">Mates, the exploded view and the assembly line are not built yet.</p>
      </aside>
    </>
  );
}
