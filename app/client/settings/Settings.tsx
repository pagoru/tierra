/** The settings dialog, laid out like Brisa's. Changes apply as they are made. */
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { icons } from "../icons";
import { definition, keys, pages, type Key } from "./schema";
import { reload, update, useSettings, type State } from "./store";
import { UpdatePanel } from "./UpdatePanel";

export function Settings({ start, onClose }: { start?: string; onClose: () => void }) {
  const state = useSettings();
  const [page, setPage] = useState<string>(start ?? pages[0].id);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void reload();
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="settings-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="settings" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1} ref={dialog}>
        <button className="close" title="Close (Esc)" aria-label="Close" onClick={onClose}>{icons.close}</button>
        <nav>
          <h4>Tierra</h4>
          {pages.map(({ id, label }) => (
            <button key={id} className={id === page ? "on" : ""} onClick={() => setPage(id)}>{label}</button>
          ))}
          <p className="file">
            {state.path}
            {state.hash && <span className="mono"> [{state.hash}]</span>}
          </p>
        </nav>
        <div className="page">
          <h2>{pages.find((p) => p.id === page)!.label}</h2>
          {state.error && <p className="bad">{state.error}</p>}
          {page === "update" && <UpdatePanel channel={state.used["update.channel"]} />}
          <div className="group">
            {keys.filter((key) => key.startsWith(`${page}.`)).map((key) => <Row key={key} name={key} state={state} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ name, state }: { name: Key; state: State }) {
  const it = definition(name);
  const modified = name in state.values;
  return (
    <div className={`option${it.type === "theme" ? " wide" : ""}${modified ? " modified" : ""}`}>
      <div className="about">
        <div className="title">
          {it.label}
          {modified && <button className="reset" onClick={() => update(name, undefined)}>Reset</button>}
        </div>
        <p>{it.description}</p>
        <code>{name}</code>
      </div>
      <Control name={name} value={state.used[name]} />
    </div>
  );
}

function Control({ name, value }: { name: Key; value: string | number | boolean }) {
  const it = definition(name);
  const [materials, setMaterials] = useState<string[]>([]);
  useEffect(() => {
    if (it.type === "material") void api.materials().then((all) => setMaterials(all.map((m) => m[0])));
  }, [it.type]);
  switch (it.type) {
    case "boolean":
      return <button className="switch" role="switch" aria-label={it.label} aria-checked={value === true} onClick={() => update(name, value !== true)} />;
    case "number":
      return (
        <div className="slider">
          <input type="range" aria-label={it.label} min={it.min} max={it.max} value={Number(value)} onChange={(e) => update(name, e.target.valueAsNumber)} />
          <output>{value} {it.unit}</output>
        </div>
      );
    case "theme":
      return (
        <div className="themes" role="radiogroup" aria-label={it.label}>
          {Object.entries(it.options).map(([id, label]) => (
            <button key={id} role="radio" aria-checked={value === id} onClick={() => update(name, id)}>
              <Sample theme={id} />
              {label}
            </button>
          ))}
        </div>
      );
    case "choice":
      return (
        <select aria-label={it.label} value={String(value)} onChange={(e) => update(name, e.target.value)}>
          {Object.entries(it.options).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      );
    case "material":
      return (
        <select aria-label={it.label} value={String(value)} onChange={(e) => update(name, e.target.value)}>
          {(materials.length ? materials : [String(value)]).map((m) => <option key={m}>{m}</option>)}
        </select>
      );
  }
}

/** A tiny window drawn with that theme's colors. */
const Sample = ({ theme }: { theme: string }) => (
  <span className="sample" data-theme={theme}>
    <span />
    <span />
  </span>
);
