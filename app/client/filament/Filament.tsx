/** The person's spools: on shelves by material, or as cards. See docs/filament.md. */
import { useState, type PointerEvent } from "react";
import { api, type Spool } from "../api";
import { askYes } from "../ContextMenu";
import { icons } from "../icons";
import { picture } from "./spool3d";
import { left, LOW, percent, PLASTICS, size, SIZES, TARES, used } from "./spools";
import { useSpools } from "./store";
import "./filament.css";

const NEW: Spool = { id: "", name: "", material: "PLA", color: "#3a9d5d", net: 1000, cardboard: false, tare: 220, scale: 1220, used: [] };
const grams = (value: number) => `${Math.round(value)} g`;

export function Filament({ onClose }: { onClose: () => void }) {
  const { spools, error, change } = useSpools();
  const [editing, setEditing] = useState<Spool>();
  const [view, setView] = useState<"shelf" | "cards">("shelf");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = spools.filter((s) => `${s.name} ${s.material} ${size(s.net)}`.toLowerCase().includes(q));

  const back = () => (editing ? setEditing(undefined) : onClose());
  return (
    <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && back()} onKeyDown={(e) => e.key === "Escape" && back()}>
      <div className="dialog filament card" role="dialog" aria-modal="true" aria-label="Filament">
        {error && <p className="bad" role="alert">{error}</p>}
        {editing ? (
          <Form
            start={editing}
            onSave={(spool) => void change(api.saveSpool(spool)).then((done) => done && setEditing(undefined))}
            onRemove={() => void askYes(`Remove “${editing.name}”?`, "Remove").then((yes) => yes && void change(api.removeSpool(editing.id)).then((done) => done && setEditing(undefined)))}
            onCancel={() => setEditing(undefined)}
          />
        ) : (
          <>
            <div className="row">
              <h2 className="grow">Filament</h2>
              <input autoFocus aria-label="Search spools" placeholder="Search spools" value={query} onChange={(e) => setQuery(e.target.value)} />
              <span className="seg">
                <button aria-pressed={view === "shelf"} onClick={() => setView("shelf")}>Shelf</button>
                <button aria-pressed={view === "cards"} onClick={() => setView("cards")}>Cards</button>
              </span>
              <button className="primary" onClick={() => setEditing(NEW)}>Add spool</button>
              <button title="Close" aria-label="Close filament" onClick={onClose}>{icons.close}</button>
            </div>
            {!spools.length && <p className="dim">No spools yet. Add the ones you have.</p>}
            {view === "shelf" ? (
              PLASTICS.filter((m) => found.some((s) => s.material === m)).map((material) => {
                const on = found.filter((s) => s.material === material);
                return (
                  <section key={material}>
                    <div className="sign">
                      <strong>{material}</strong>
                      <span className="dim">{on.length} {on.length > 1 ? "spools" : "spool"} · {(on.reduce((sum, s) => sum + left(s), 0) / 1000).toFixed(2)} kg</span>
                    </div>
                    <div className="shelf">
                      {on.map((s) => (
                        <button key={s.id} className="book" title={`${s.name}: ${grams(left(s))} of ${size(s.net)}`} onClick={() => setEditing(s)}>
                          <span className="stand"><img alt="" src={picture(s, left(s), 0.95, true)} /></span>
                          <span className="name cut">{s.name}</span>
                          <span className="dim">{grams(left(s))}{percent(s) <= LOW && <span className="bad"> · low</span>}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })
            ) : (
              <div className="spool-cards">
                {found.map((s) => (
                  <button key={s.id} className="spool-card" onClick={() => setEditing(s)}>
                    <img alt="" src={picture(s, left(s), 0.62)} />
                    <strong className="cut">{s.name}</strong>
                    <span className="dim">{s.material} · {size(s.net)} · {s.cardboard ? "cardboard" : "plastic"}</span>
                    <Bar value={percent(s)} />
                    <span className="row"><span className="grow">{grams(left(s))} left</span><span className="dim">{percent(s)}%</span></span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export const Bar = ({ value }: { value: number }) => (
  <span className="bar"><i className={value <= LOW ? "low" : ""} style={{ width: `${value}%` }} /></span>
);

type FormProps = { start: Spool; onSave: (spool: Spool) => void; onRemove: () => void; onCancel: () => void };

function Form({ start, onSave, onRemove, onCancel }: FormProps) {
  const [spool, setSpool] = useState(start);
  const [yaw, setYaw] = useState(0.62);
  const [from, setFrom] = useState<number>();
  const set = (next: Partial<Spool>) => setSpool((now) => ({ ...now, ...next }));
  /** A new weight on the scale starts the history over. */
  const shown = spool.scale === start.scale ? spool : { ...spool, used: [] };
  const turn = (e: PointerEvent) => {
    if (from === undefined) return;
    setYaw((now) => Math.round((now + (e.clientX - from) * 0.012) * 50) / 50);
    setFrom(e.clientX);
  };
  const number = (label: string, key: "scale" | "tare") => (
    <label className="field wide">
      <span>{label}</span>
      <input type="number" min={0} aria-label={label} value={spool[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} />
    </label>
  );
  const preset = TARES.find(([, g, cardboard]) => g === spool.tare && cardboard === spool.cardboard)?.[0] ?? "";
  return (
    <form className="spool-form" onSubmit={(e) => (e.preventDefault(), onSave(shown))}>
      <h2>{start.id ? "Spool" : "New spool"}</h2>
      <div className="split">
        <div>
          <img
            alt="The spool"
            draggable={false}
            src={picture(shown, left(shown), yaw)}
            onPointerDown={(e) => (setFrom(e.clientX), e.currentTarget.setPointerCapture(e.pointerId))}
            onPointerUp={() => setFrom(undefined)}
            onPointerMove={turn}
          />
          <p className="dim">Drag to turn</p>
        </div>
        <div className="fields">
          <label className="field wide"><span>Name</span><input autoFocus aria-label="Name" value={spool.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="field wide">
            <span>Material</span>
            <select value={spool.material} onChange={(e) => set({ material: e.target.value })}>{PLASTICS.map((m) => <option key={m}>{m}</option>)}</select>
          </label>
          <label className="field wide"><span>Color</span><input type="color" value={spool.color} onChange={(e) => set({ color: e.target.value })} /></label>
          <label className="field wide">
            <span>Size</span>
            <select value={spool.net} onChange={(e) => set({ net: Number(e.target.value) })}>{SIZES.map((g) => <option key={g} value={g}>{size(g)}</option>)}</select>
          </label>
          <label className="field wide">
            <span>Spool made of</span>
            <select value={spool.cardboard ? "cardboard" : "plastic"} onChange={(e) => set({ cardboard: e.target.value === "cardboard" })}>
              <option value="plastic">Plastic</option>
              <option value="cardboard">Cardboard</option>
            </select>
          </label>
          <label className="field wide">
            <span>Empty spool type</span>
            <select
              value={preset}
              onChange={(e) => {
                const found = TARES.find(([name]) => name === e.target.value);
                if (found) set({ tare: found[1], cardboard: found[2] });
              }}
            >
              <option value="">Custom</option>
              {TARES.map(([name]) => <option key={name}>{name}</option>)}
            </select>
          </label>
          {number("Empty spool weight (g)", "tare")}
          {number("Weight on the scale (g)", "scale")}
        </div>
      </div>
      <strong>{grams(left(shown))} of filament left ({percent(shown)}%)</strong>
      <span className="dim">{grams(shown.scale)} on the scale − {grams(shown.tare)} empty spool{used(shown) > 0 && ` − ${grams(used(shown))} used since`}</span>
      <Bar value={percent(shown)} />
      {shown.used.length > 0 && (
        <div className="uses">
          {shown.used.map((u, i) => [<span key={`w${i}`} className="cut">{u.what}</span>, <span key={`g${i}`}>−{grams(u.grams)}</span>])}
        </div>
      )}
      <div className="row">
        <button className="primary" disabled={!spool.name.trim()}>Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
        <span className="grow" />
        {start.id && <button type="button" className="bad" onClick={onRemove}>Remove spool</button>}
      </div>
    </form>
  );
}
