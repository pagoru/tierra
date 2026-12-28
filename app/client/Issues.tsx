/** Tierra's own issues, filed from inside it: Brisa's Issues card, beside the work (app/cad/src/issues.rs). */
import { useCallback, useEffect, useState, type KeyboardEvent as Key } from "react";
import { api, type Board, type Draft, type IssueFile } from "./api";
import { icons } from "./icons";

const PRIORITIES: [string, string, string][] = [
  ["p0", "Urgent", "M3.5 8L8 3.5L12.5 8M3.5 12.5L8 8l4.5 4.5"],
  ["p1", "High", "M3.5 10L8 5.5l4.5 4.5"],
  ["p2", "Medium", "M3.5 6h9M3.5 10h9"],
  ["p3", "Low", "M3.5 6L8 10.5L12.5 6"],
];
const AREAS = ["app", "geometry", "cad", "print", "docs", "other"];
const EVERY_MS = 5 * 60_000;

const areaOf = (tab: string) => (tab === "Design" || tab === "Assembly" || tab === "Code" ? "cad" : tab === "Print" ? "print" : "app");

function Priority({ p, named }: { p: string; named?: boolean }) {
  const [, name, path] = PRIORITIES.find(([id]) => id === p) ?? PRIORITIES[2];
  return (
    <span className={`prio ${p}`} title={`${name} (${p})`}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      {named && name}
    </span>
  );
}

type Issue = { path: string; id: string; type: string; status: string; priority: string; area: string; summary: string; sections: [string, string][] };

/** Front matter with one `name: value` per line, then `## ` sections. */
function parse({ path, text }: IssueFile): Issue {
  const [, head = "", body = text] = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text) ?? [];
  const fields: Record<string, string> = {};
  for (const line of head.split(/\r?\n/)) {
    const [, name, raw = ""] = /^(\w+):\s*(.*)$/.exec(line) ?? [];
    if (!name) continue;
    let value = raw.trim();
    if (/^".*"$/.test(value)) {
      try {
        value = String(JSON.parse(value));
      } catch {
        value = value.slice(1, -1);
      }
    } else value = value.replace(/\s+#.*$/, "");
    fields[name] = value;
  }
  const sections = body.split(/^## /m).slice(1).map((part): [string, string] => {
    const at = part.indexOf("\n");
    return [part.slice(0, at).trim(), part.slice(at + 1).trim()];
  });
  const { id = "", type = "", status = "open", priority = "p2", area = "", summary = path } = fields;
  return { path, id, type, status, priority, area, summary, sections: sections.filter(([, value]) => value && value !== "n/a") };
}

/** What a click on the app is called in an issue. */
function placeOf(el: HTMLElement) {
  const button = el.closest("button, label, .item");
  const name = button?.getAttribute("aria-label") || button?.textContent?.trim() || button?.getAttribute("title");
  const zone = el.closest(".titlebar") ? "Header" : el.closest(".steps") ? "History bar" : el.closest(".view") ? "3D view" : el.closest(".side.right") ? "Right panel" : el.closest(".side") ? "Left panel" : "Window";
  return [zone, name && name.slice(0, 40)].filter(Boolean).join(" › ");
}

/** While `picking`, a click names the spot and does nothing else. */
function usePick(picking: boolean, done: (place?: string) => void) {
  useEffect(() => {
    if (!picking) return;
    let last: Element | undefined;
    const own = (e: Event) => !!(e.target as HTMLElement).closest(".picking");
    const move = (e: Event) => {
      last?.classList.remove("picked");
      const t = e.target as HTMLElement;
      if (t.closest(".issues")) return;
      last = t.closest("button, label, .item, .view, .side, .steps") ?? t;
      last.classList.add("picked");
    };
    const stop = (e: Event) => {
      if (own(e)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const click = (e: Event) => {
      stop(e);
      if (!own(e)) done(placeOf(e.target as HTMLElement));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
    };
    const events = [["mouseover", move], ["pointerdown", stop], ["mousedown", stop], ["pointerup", stop], ["mouseup", stop], ["click", click], ["contextmenu", stop]] as const;
    for (const [name, run] of events) window.addEventListener(name, run, true);
    window.addEventListener("keydown", key);
    return () => {
      last?.classList.remove("picked");
      for (const [name, run] of events) window.removeEventListener(name, run, true);
      window.removeEventListener("keydown", key);
    };
  }, [picking, done]);
}

const EMPTY = { kind: "bug", priority: "p2", area: "", summary: "", description: "", steps: "", expected: "", actual: "", place: "" };
/** What is being written stays while the panel is closed. */
let kept = EMPTY;

export function Issues({ where, onClose }: { where: { tab: string; project?: string }; onClose: () => void }) {
  const [board, setBoard] = useState<Board>();
  const [shown, setShown] = useState("");
  const [filter, setFilter] = useState("");
  const [closed, setClosed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState(kept);
  const [environment, setEnvironment] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  kept = draft;

  const read = useCallback(async (fetch: boolean) => {
    try {
      setBoard(await api.issues(fetch));
    } catch (e) {
      setError(String(e));
    }
  }, []);
  useEffect(() => {
    // What was read last shows at once; the repository is asked after.
    void read(false).then(() => read(true));
    void api.environment().then(setEnvironment, () => {});
    const again = () => void read(true);
    const timer = setInterval(again, EVERY_MS);
    window.addEventListener("online", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", again);
    };
  }, [read]);

  const picked = useCallback((place?: string) => {
    if (place) setDraft((d) => ({ ...d, place }));
    setPicking(false);
  }, []);
  usePick(picking, picked);

  const bug = draft.kind === "bug";
  const area = draft.area || areaOf(where.tab);
  const all = (board?.issues ?? []).map(parse);
  const waiting = (board?.waiting ?? []).map(parse);
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (list: Issue[]) => list.filter((i) => words.every((w) => `${i.id} ${i.summary} ${i.type} ${i.area} ${i.priority}`.toLowerCase().includes(w)));
  const isClosed = (i: Issue) => ["done", "wontfix", "duplicate"].includes(i.status);
  const open = matching(all.filter((i) => !isClosed(i))).sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id));
  const done = matching(all.filter(isClosed)).sort((a, b) => b.id.localeCompare(a.id));
  const one = [...waiting, ...all].find((i) => i.path === shown);

  const show = (path: string) => (setShown(path), setNote(""), setError(""));
  const create = async () => {
    if (!draft.summary.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const filed = await api.createIssue({ ...draft, area, tab: where.tab, project: where.project ?? "" } satisfies Draft);
      setDraft(EMPTY);
      await read(false);
      setShown(filed.path);
      setNote(filed.id ? `Sent as #${filed.id} to the issues branch.` : "It could not be sent. It is kept here and sent later.");
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  };
  const submitKey = (e: Key) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void create();
    }
  };

  const text = (name: "description" | "steps" | "expected" | "actual", title: string, hint: string, rows = 3) => (
    <label>
      {title}
      <textarea rows={rows} placeholder={hint} value={draft[name]} onChange={(e) => setDraft({ ...draft, [name]: e.target.value })} />
    </label>
  );
  const select = (title: string, value: string, options: string[], set: (value: string) => void) => (
    <label>
      {title}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
  const row = (i: Issue) => (
    <button key={i.path} className="issue-row" onClick={() => show(i.path)}>
      <span className={`kind ${i.type}`} title={i.type} />
      {i.id && <span className="mono dim">#{i.id}</span>}
      <span className="grow cut">{i.summary}</span>
      <Priority p={i.priority} />
    </button>
  );

  return (
    <aside className="issues card" aria-label="Issues">
      <div className="row">
        {shown ? <button onClick={() => show("")}>‹ Issues</button> : <h2 className="grow">Tierra issues</h2>}
        {shown ? <span className="grow" /> : <button className="primary" onClick={() => show("new")}>{draft.summary || draft.place ? "Continue New Issue" : "New Issue"}</button>}
        <button title="Close" aria-label="Close issues" onClick={onClose}>{icons.close}</button>
      </div>
      {error && <div className="bad path" role="alert">{error}</div>}
      {!shown && (
        <>
          <input aria-label="Filter issues" placeholder="Filter issues…" value={filter} spellCheck={false} onChange={(e) => setFilter(e.target.value)} />
          <div className="list">
            {waiting.length > 0 && <div className="heading">Waiting to be sent · {waiting.length}</div>}
            {matching(waiting).map(row)}
            <div className="heading">Open · {open.length}</div>
            {open.map(row)}
            <button className="heading" onClick={() => setClosed(!closed)}>{closed || filter ? "▾" : "▸"} Done · {done.length}</button>
            {(closed || filter) && done.map(row)}
          </div>
          <span className="dim small" title={board?.offline ?? undefined}>
            {icons.branch}
            {board ? `${board.offline ? "Offline · " : ""}issues branch of ${board.repository}` : "Reading…"}
          </span>
          {board?.offline && <span className="dim small cut" title={board.offline}>{board.offline}</span>}
        </>
      )}
      {shown === "new" && (
        <form onSubmit={(e) => (e.preventDefault(), void create())} onKeyDown={submitKey}>
          <div className="list">
            <label>Summary<input autoFocus placeholder="One line" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
            <div className="two">
              {select("Type", draft.kind, ["bug", "feature"], (kind) => setDraft({ ...draft, kind }))}
              {select("Area", area, AREAS, (area) => setDraft({ ...draft, area }))}
            </div>
            <div className="field-set">
              Priority
              <div className="prios">
                {PRIORITIES.map(([id]) => (
                  <button type="button" key={id} aria-pressed={draft.priority === id} onClick={() => setDraft({ ...draft, priority: id })}><Priority p={id} named /></button>
                ))}
              </div>
            </div>
            <div className="field-set">
              Place
              <span className="row">
                <span className={draft.place ? "place grow" : "place grow dim"}>{draft.place || "Not set"}</span>
                <button type="button" className="pick" onClick={() => setPicking(true)}>Point at it</button>
              </span>
            </div>
            {text("description", "Description", bug ? "What is wrong" : "What you want, and why", 4)}
            {bug && text("steps", "Steps to reproduce", "1.")}
            {text("expected", "Expected", "What should happen")}
            {bug && text("actual", "Actual", "What happens now")}
            <div className="auto">
              <span className="dim">Added for you</span>
              <span className="mono">{[environment, where.tab, where.project].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          <div className="row">
            <span className="grow" />
            <button type="button" onClick={() => (setDraft(EMPTY), show(""))}>Cancel</button>
            <button className="primary" disabled={!draft.summary.trim() || busy}>{busy ? "Creating…" : "Create Issue"}</button>
          </div>
        </form>
      )}
      {one && (
        <div className="list">
          {note && <div className="sent" role="status">{note}</div>}
          <h2>{one.summary} {one.id && <span className="dim">#{one.id}</span>}</h2>
          <span className="row dim">{one.type} · {one.status} · <Priority p={one.priority} named /> · {one.area}</span>
          {one.sections.map(([title, value]) => <section key={title}><div className="heading">{title}</div><p className="path">{value}</p></section>)}
        </div>
      )}
      {picking && <div className="picking">Click the spot you mean. Esc cancels.</div>}
    </aside>
  );
}
