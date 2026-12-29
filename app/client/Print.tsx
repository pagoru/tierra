import { useState } from "react";
import { api, type Snapshot } from "./api";
import { UsePanel } from "./filament/UsePanel";
import { useUnits } from "./units";

/** Files for the slicer. Slicing and sending to the printer come later. */
export function Print({ open, onSaved, onError }: { open: Snapshot; onSaved: () => void; onError: (why: string) => void }) {
  const u = useUnits();
  const [saved, setSaved] = useState("");
  const save = (part: string | null, format: "step" | "stl") =>
    void api.export(open.id, part, format).then((path) => (setSaved(path), onError(""), onSaved()), (e) => onError(String(e)));
  const { parts } = open.document;
  return (
    <aside className="side right card">
      <h2>Export</h2>
      {parts.map((p) => {
        const view = open.parts.find((v) => v.id === p.id);
        return (
          <div className="item" key={p.id}>
            <span className="swatch" style={{ background: p.color }} />
            <span className="grow cut">{p.name}<br /><span className="dim">{p.material}, {u.mass(view?.mass ?? 0)} solid</span></span>
            <button disabled={!!view?.failure} onClick={() => save(p.id, "stl")}>STL</button>
            <button disabled={!!view?.failure} onClick={() => save(p.id, "step")}>STEP</button>
          </div>
        );
      })}
      <UsePanel open={open} onError={onError} />
      <h2>Files</h2>
      {parts.length ? <button className="primary" onClick={() => save(null, "step")}>Export all as STEP</button> : <p className="dim">No parts yet.</p>}
      {saved && <p className="path" role="status">Saved to {saved}</p>}
      <p className="dim">Slicing and sending to the MINI+ are not built yet. Slice the STL in PrusaSlicer for now.</p>
    </aside>
  );
}
