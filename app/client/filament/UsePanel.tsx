/** In the Print tab: whether a spool is enough for a part, and taking the filament once printed. */
import { useEffect, useRef, useState } from "react";
import { api, type Snapshot, type Spool } from "../api";
import { useUnits } from "../units";
import { turned } from "./spool3d";
import { left, size } from "./spools";
import { useSpools } from "./store";
import "./filament.css";

/** Purge line and skirt, until the slicer says what a print really takes. */
const SCRAP = 3;
const SPIN = 1500;

export function UsePanel({ open, onError }: { open: Snapshot; onError: (why: string) => void }) {
  const u = useUnits();
  const { spools, error, change } = useSpools();
  const [part, setPart] = useState("");
  const [spool, setSpool] = useState("");
  const [scrap, setScrap] = useState(SCRAP);
  const [taking, setTaking] = useState<{ spool: Spool; grams: number }>();
  const [note, setNote] = useState("");
  useEffect(() => void (error && onError(error)), [error]);

  const chosen = open.document.parts.find((p) => p.id === part) ?? open.document.parts[0];
  const mass = open.parts.find((v) => v.id === chosen?.id)?.mass ?? 0;
  const fitting = [...spools].sort((a, b) => Number(b.material === chosen?.material) - Number(a.material === chosen?.material));
  const from = spools.find((s) => s.id === spool) ?? fitting[0];
  const need = mass + scrap;

  if (!chosen) return null;
  if (!from) return <p className="dim">Add your spools with the spool button above to see if one is enough.</p>;
  const take = () => {
    setTaking({ spool: from, grams: need });
    setNote("");
  };
  const done = () => {
    const { spool, grams } = taking!;
    void change(api.useFilament(spool.id, chosen.name, grams)).then((ok) => {
      setTaking(undefined);
      if (ok) setNote(`${u.mass(grams)} taken from ${spool.name}.`);
    });
  };
  return (
    <div className="use">
      <label className="field wide">
        <span>Part</span>
        <select value={chosen.id} disabled={!!taking} onChange={(e) => setPart(e.target.value)}>
          {open.document.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="field wide">
        <span>Spool</span>
        <select value={from.id} disabled={!!taking} onChange={(e) => setSpool(e.target.value)}>
          {fitting.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.material}, {size(s.net)} ({u.mass(left(s))})</option>)}
        </select>
      </label>
      {taking ? (
        <Spin {...taking} onDone={done} />
      ) : (
        <>
          <label className="field"><span>Supports and scrap (g)</span><input type="number" min={0} value={scrap} onChange={(e) => setScrap(Math.max(0, Number(e.target.value)))} /></label>
          <p>{left(from) >= need ? `Needs ${u.mass(need)}: ${u.mass(left(from) - need)} left after.` : <span className="bad">Needs {u.mass(need)}: {u.mass(need - left(from))} short.</span>}</p>
          {from.material !== chosen.material && <p className="bad">The part is {chosen.material}, this spool is {from.material}.</p>}
          <button className="primary" disabled={!mass} onClick={take}>Mark as printed</button>
          {note && <p className="dim" role="status">{note}</p>}
        </>
      )}
    </div>
  );
}

/** The spool turns while the grams go down, then `onDone`. */
function Spin({ spool, grams, onDone }: { spool: Spool; grams: number; onDone: () => void }) {
  const u = useUnits();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [now, setNow] = useState(left(spool));
  useEffect(() => {
    let frame = 0;
    const began = performance.now();
    const tick = (time: number) => {
      const at = Math.min(1, Math.max(0, (time - began) / SPIN));
      const remaining = Math.max(0, left(spool) - grams * at);
      turned(canvas.current!, spool, remaining, at * Math.PI * 3);
      setNow(remaining);
      if (at < 1) frame = requestAnimationFrame(tick);
      else onDone();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      <canvas ref={canvas} width={440} height={440} />
      <strong>{u.mass(now)} left</strong>
    </>
  );
}
