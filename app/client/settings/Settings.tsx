/** The settings dialog, laid out like Brisa's. Changes apply as they are made. */
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { icons } from "../icons";
import { definition, keys, pages, type Key } from "./schema";
import { reload, update, useSettings, type State } from "./store";
import { UnitSystem } from "./UnitSystem";
import { SyncPanel, type SyncActions } from "../sync/SyncPanel";
import { UpdatePanel } from "./UpdatePanel";

export function Settings({ start, onClose, sync }: { start?: string; onClose: () => void; sync: SyncActions }) {
  const state = useSettings();
  const [page, setPage] = useState<string>(start ?? pages[0].id);
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  /** A setting fits when each word is in its name, description or key, or in the name of its page. */
  const found = (id: string) =>
    keys.filter((key) => {
      const { label, description } = definition(key);
      const text = `${label} ${description} ${key} ${pages.find((p) => p.id === id)!.label}`.toLowerCase();
      return key.startsWith(`${id}.`) && words.every((word) => text.includes(word));
    });
  /** The Sync page is not a list of settings: these words find it. */
  const matches = (id: string) => found(id).length > 0 || (id === "sync" && words.every((word) => "sync settings projects repository github computers".includes(word)));
  const shown = pages.filter(({ id }) => (searching ? matches(id) : id === page));
  /** Appearance can stand to the side, to see each change on the app. */
  const [peek, setPeek] = useState(false);
  const aside = peek && !searching && page === "appearance";
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void reload();
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className={`settings-backdrop${aside ? " aside" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="settings" role="dialog" aria-modal="true" aria-label="Settings" tabIndex={-1} ref={dialog}>
        <button className="close" title="Close (Esc)" aria-label="Close" onClick={onClose}>{icons.close}</button>
        <nav>
          <label className="query">
            {icons.search}
            <input
              placeholder="Search settings"
              aria-label="Search settings"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && query && (setQuery(""), e.stopPropagation())}
            />
          </label>
          <h4>Tierra</h4>
          {pages.map(({ id, label }) => (
            <button key={id} className={!searching && id === page ? "on" : ""} disabled={searching && !matches(id)} onClick={() => (setQuery(""), setPage(id), setPeek(false))}>
              {label}
            </button>
          ))}
          <p className="file">
            {state.path}
            {state.hash && <span className="mono"> [{state.hash}]</span>}
          </p>
        </nav>
        <div className="page">
          {state.error && <p className="bad">{state.error}</p>}
          {!shown.length && <p className="dim none">No settings match “{query}”</p>}
          {shown.map(({ id, label }) => (
            <section key={id}>
              <h2>
                {label}
                {!searching && id === "appearance" && <button className="see" onClick={() => setPeek(!peek)}>{peek ? "Back to Settings" : "See on app"}</button>}
              </h2>
              {!searching && id === "update" && <UpdatePanel channel={state.used["update.channel"]} />}
              {!searching && id === "units" && <UnitSystem used={state.used} />}
              {id === "sync" && <SyncPanel {...sync} />}
              {found(id).length > 0 && (
                <div className="group">
                  {found(id).map((key) => <Row key={key} name={key} state={state} />)}
                </div>
              )}
            </section>
          ))}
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
    case "color":
      // With no color of its own, the field shows the theme's.
      return <input type="color" aria-label={it.label} value={String(value) || themed(name)} onChange={(e) => update(name, e.target.value)} />;
    case "text":
      return <input aria-label={it.label} placeholder={it.placeholder} spellCheck={false} value={String(value)} onChange={(e) => update(name, e.target.value || undefined)} />;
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

/** What a color that follows the theme looks like now. */
function themed(name: Key) {
  const found = getComputedStyle(document.documentElement).getPropertyValue(name === "appearance.viewColor" ? "--view" : "--glow-sample").trim();
  return /^#[0-9a-f]{6}$/i.test(found) ? found : "#000000";
}

/** A tiny window drawn with that theme's colors. */
const Sample = ({ theme }: { theme: string }) => (
  <span className="sample" data-theme={theme}>
    <span />
    <span />
  </span>
);
