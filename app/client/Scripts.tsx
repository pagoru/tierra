/** What the project's scripts add to the app: menus, and the form for an action's parameters. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api, type Entry, type Menus, type ScriptAction, type Snapshot } from "./api";
import { icons } from "./icons";

/** `part` is the one that was right-clicked. */
export type Start = (file: string, action: ScriptAction, part?: string) => void;

function useMenus(id: string, part: string | null, onError: (why: string) => void) {
  const [menus, setMenus] = useState<Menus>();
  const [again, setAgain] = useState(0);
  // Read again each time a menu opens, so that a script that was just saved shows.
  useEffect(() => void api.scripts(id, part).then(setMenus, (e) => onError(String(e))), [id, part, again, onError]);
  return { menus, reload: () => setAgain((n) => n + 1) };
}

function Entries({ entry, run }: { entry: Entry; run: (action: ScriptAction) => void }): ReactNode {
  if (entry.kind === "separator") return <div className="separator" />;
  if (entry.kind === "view" || entry.kind === "feature" || entry.kind === "motion") return null;
  if (entry.kind === "menu") {
    return (
      <div className="group" role="group" aria-label={entry.name}>
        <div className="heading">{entry.name}</div>
        {entry.items.map((item, i) => <Entries key={i} entry={item} run={run} />)}
      </div>
    );
  }
  return (
    <button role="menuitem" disabled={!entry.enabled} onClick={() => run(entry)}>
      {entry.name}{entry.params.length > 0 && "…"}
    </button>
  );
}

function List({ menus, where, start, part, close }: { menus: Menus; where: "bar" | "part"; start: Start; part?: string; close: () => void }) {
  const shown = menus.menus.filter((m) => "where" in m.entry && m.entry.where === where);
  return (
    <>
      {shown.map(({ file, entry }) => <Entries key={file} entry={entry} run={(action) => (close(), start(file, action, part))} />)}
      {menus.errors.map((e) => <p key={e.file} className="bad broken">{e.why.startsWith(e.file) ? e.why : `${e.file}: ${e.why}`}</p>)}
    </>
  );
}

type BarProps = {
  open: Snapshot;
  start: Start;
  close: () => void;
  onNote: (text: string) => void;
  onError: (why: string) => void;
  /** Views that are turned off, by file. */
  hidden: Set<string>;
  onToggle: (file: string) => void;
};

export function ScriptsMenu({ open, start, close, onNote, onError, hidden, onToggle }: BarProps) {
  const { menus, reload } = useMenus(open.id, null, onError);
  if (!menus) return <p className="dim broken">Reading the scripts…</p>;
  return (
    <>
      <List menus={menus} where="bar" start={start} close={close} />
      {menus.menus.some((m) => m.entry.kind === "view") && <div className="heading">On the 3D view</div>}
      {menus.menus.map(({ file, entry }) =>
        entry.kind === "view" ? (
          <label key={file} className="check">
            <input type="checkbox" checked={!hidden.has(file)} onChange={() => onToggle(file)} />
            {entry.name}
          </label>
        ) : null,
      )}
      {!menus.menus.length && !menus.errors.length && <p className="dim broken">No scripts yet.</p>}
      <div className="separator" />
      <button
        role="menuitem"
        onClick={() => void api.startScripts(open.id).then((folder) => (reload(), onNote(`Scripts are in ${folder}`)), (e) => onError(String(e)))}
      >
        {icons.plus}Add example scripts
      </button>
      <p className="dim broken path">{open.path}/scripts</p>
    </>
  );
}

export type At = { x: number; y: number; part: string };

/** The menu of a right-clicked part. */
export function PartMenu({ id, at, start, close, onError }: { id: string; at: At; start: Start; close: () => void; onError: (why: string) => void }) {
  const { menus } = useMenus(id, at.part, onError);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", key);
    };
  }, [close]);
  // Kept inside the window.
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.left = `${Math.min(at.x, window.innerWidth - el.offsetWidth - 8)}px`;
    el.style.top = `${Math.max(8, Math.min(at.y, window.innerHeight - el.offsetHeight - 8))}px`;
  });
  const none = menus && !menus.errors.length && !menus.menus.some((m) => "where" in m.entry && m.entry.where === "part");
  return (
    <div className="menu context" role="menu" ref={box}>
      {menus && <List menus={menus} where="part" start={start} part={at.part} close={close} />}
      {none && <p className="dim broken">No actions for parts. Add them with the Scripts menu.</p>}
    </div>
  );
}

export function Params({ action, onRun, onCancel }: { action: ScriptAction; onRun: (values: Record<string, string>) => Promise<boolean>; onCancel: () => void }) {
  const [values, setValues] = useState(() => Object.fromEntries(action.params.map((p) => [p.name, p.start])));
  const [busy, setBusy] = useState(false);
  const set = (name: string, value: string) => setValues((all) => ({ ...all, [name]: value }));
  return (
    <div className="shade" onKeyDown={(e) => (e.key === "Escape" && onCancel(), e.stopPropagation())}>
      <form
        className="card dialog"
        role="dialog"
        aria-label={action.name}
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void onRun(values).then(() => setBusy(false));
        }}
      >
        <h2>{action.name}</h2>
        {action.params.map((p, i) => (
          <label className="field" key={p.name}>
            <span>{p.name}</span>
            {p.type === "choice" ? (
              <select autoFocus={i === 0} value={values[p.name]} onChange={(e) => set(p.name, e.target.value)}>
                {p.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : (
              <input autoFocus={i === 0} spellCheck={false} value={values[p.name]} onChange={(e) => set(p.name, e.target.value)} />
            )}
          </label>
        ))}
        <div className="row">
          <button className="primary" disabled={busy}>Run</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

type Kept = Extract<Entry, { kind: "feature" | "motion" }>;

/** The scripts of one kind that a panel of the app lists: features of a part, or motions. */
export function useScripts<K extends Kept["kind"]>(kind: K, id?: string, hash?: string) {
  const [scripts, setScripts] = useState<(Extract<Kept, { kind: K }> & { file: string })[]>([]);
  useEffect(() => {
    if (!id) return;
    // What is wrong with a script shows in the Scripts menu.
    void api.scripts(id, null).then((m) =>
      setScripts(m.menus.flatMap(({ file, entry }) => (entry.kind === kind ? [{ ...(entry as Extract<Kept, { kind: K }>), file }] : []))),
    );
  }, [kind, id, hash]);
  return scripts;
}
