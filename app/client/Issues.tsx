/** Tierra's own issues, filed from inside it: Brisa's Issues card, beside the work (app/cad/src/issues.rs). */
import { keys } from "./keys";
import { useCallback, useEffect, useState, type ClipboardEvent as Paste, type KeyboardEvent as Key } from "react";
import { api, type Board, type Draft, type Edit, type IssueFile } from "./api";
import { icons } from "./icons";
import { useSettings } from "./settings/store";

const PRIORITIES: [string, string, string][] = [
  ["p0", "Urgent", "M3.5 8L8 3.5L12.5 8M3.5 12.5L8 8l4.5 4.5"],
  ["p1", "High", "M3.5 10L8 5.5l4.5 4.5"],
  ["p2", "Medium", "M3.5 6h9M3.5 10h9"],
  ["p3", "Low", "M3.5 6L8 10.5L12.5 6"],
];
const AREAS = ["app", "geometry", "cad", "print", "docs", "other"];
const STATUSES = ["open", "in-progress", "done", "wontfix", "duplicate"];
const CLOSED = STATUSES.slice(2);

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function ago(at: number, now: number) {
  const min = Math.floor((now - at) / 60_000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : `${Math.floor(min / 1440)} d ago`;
}

const areaOf = (tab: string) => (tab === "Design" || tab === "Assembly" || tab === "Scripting" ? "cad" : tab === "Print" ? "print" : "app");

function Priority({ p, named }: { p: string; named?: boolean }) {
  const [, name, path] = PRIORITIES.find(([id]) => id === p) ?? PRIORITIES[2];
  return (
    <span className={`prio ${p}`} title={`${name} (${p})`}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
      {named && name}
    </span>
  );
}

type Issue = { path: string; text: string; resolution: string; id: string; type: string; status: string; priority: string; area: string; summary: string; sections: [string, string][] };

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
  const { id = "", type = "", status = "open", priority = "p2", area = "", summary = path, resolution = "" } = fields;
  return { path, text, resolution, id, type, status, priority, area, summary, sections: sections.filter(([, value]) => value && value !== "n/a") };
}

/** What can be pointed at. Anything else counts as itself. */
const SPOTS = "button, label, input, select, textarea, a, li, p, h1, h2, h3, canvas, [role=tab], [role=menuitem], .item, .badge, .location, .card";

/** What a spot of the app is called in an issue. */
function placeOf(el: Element) {
  const zones = [[".titlebar", "Header"], [".steps", "History bar"], [".menu", "Menu"], [".dialog", "Dialog"], [".settings-backdrop", "Settings"], [".search-backdrop", "Search"], [".issues", "Issues panel"], [".view", "3D view"], [".side.right", "Right panel"], [".side", "Left panel"]];
  const zone = zones.find(([css]) => el.closest(css))?.[1] ?? "Window";
  const field = el.matches("input, select, textarea") ? el.closest("label")?.firstChild?.textContent || el.getAttribute("placeholder") : "";
  const inside = el.matches(".card, .side") ? el.querySelector("h1, h2, h3, .heading, strong")?.textContent : el.textContent;
  const name = (el.getAttribute("aria-label") || field || inside || el.getAttribute("title") || el.tagName.toLowerCase()).replace(/\s+/g, " ").trim();
  return [zone, name.slice(0, 40)].filter(Boolean).join(" › ");
}

type Spot = { place: string; box: DOMRect };

/** A layer over the whole window: it frames what is under the pointer and takes the click, so that
 *  disabled buttons and the 3D view can be named too. Shift lets the app be used, to open a menu. */
function Picker({ done }: { done: (place?: string) => void }) {
  const [spot, setSpot] = useState<Spot>();
  const [through, setThrough] = useState(false);
  useEffect(() => {
    const under = (e: MouseEvent): Spot | undefined => {
      const el = document.elementsFromPoint(e.clientX, e.clientY).find((el) => !el.closest(".pick-layer"));
      if (!el) return;
      const target = el.closest(SPOTS) ?? el;
      return { place: placeOf(target), box: target.getBoundingClientRect() };
    };
    const move = (e: PointerEvent) => {
      setThrough(e.shiftKey);
      setSpot(e.shiftKey ? undefined : under(e));
    };
    const take = (e: MouseEvent) => {
      if (e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "click") done(under(e)?.place);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
      if (e.key === "Shift") {
        setThrough(e.type === "keydown");
        setSpot(undefined);
      }
    };
    const taken = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "contextmenu"] as const;
    for (const name of taken) window.addEventListener(name, take, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    return () => {
      for (const name of taken) window.removeEventListener(name, take, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
    };
  }, [done]);
  const { place, box } = spot ?? {};
  return (
    <div className={through ? "pick-layer through" : "pick-layer"}>
      {box && (
        <>
          <div className="pick-box" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />
          <div className="pick-name" style={{ left: Math.max(4, Math.min(box.left, window.innerWidth - 320)), top: box.bottom + 30 < window.innerHeight ? box.bottom + 4 : Math.max(4, box.top - 26) }}>{place}</div>
        </>
      )}
      <div className="picking">{through ? "Use the app. Release Shift to point." : "Click the spot you mean. Hold Shift to open menus. Esc cancels."}</div>
    </div>
  );
}

type Images = Record<string, string[]>;
/** Pasted ones are data URLs until they are sent, then files beside the issues. */
const IMAGE = /!\[[^\]]*\]\(((?:data:image\/|\.\.\/images\/)[^)]+)\)/g;
const imagesIn = (value: string) => [...value.matchAll(IMAGE)].map((m) => m[1]);
const textIn = (value: string) => value.replace(IMAGE, "").trim();

/** The pictures on the clipboard, as data URLs. */
function pasted(e: Paste, add: (url: string) => void) {
  const files = [...e.clipboardData.items].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean) as File[];
  if (!files.length) {
    // WebKitGTK shows nothing at all for a picture, so the clipboard is read natively.
    if (e.clipboardData.types.length) return;
    e.stopPropagation();
    void api.clipboardImage().then((url) => url && add(url), () => {});
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  for (const file of files) {
    const reader = new FileReader();
    reader.onload = () => add(String(reader.result));
    reader.readAsDataURL(file);
  }
}

function Thumb({ link, at, open, remove }: { link: string; at: number; open: (url: string) => void; remove?: () => void }) {
  const [url, setUrl] = useState(link.startsWith("data:") ? link : "");
  useEffect(() => {
    if (link.startsWith("data:")) setUrl(link);
    else void api.issueImage(link).then(setUrl, () => setUrl(""));
  }, [link]);
  return (
    <span className="thumb">
      <button type="button" className="open" aria-label={`Open image ${at + 1}`} onClick={() => url && open(url)}>{url && <img src={url} alt="" />}</button>
      {remove && <button type="button" className="drop" aria-label={`Remove image ${at + 1}`} onClick={remove}>{icons.close}</button>}
    </span>
  );
}

function Thumbs({ list, open, remove }: { list: string[]; open: (url: string) => void; remove?: (at: number) => void }) {
  if (!list.length) return null;
  return (
    <div className="thumbs">
      {list.map((link, at) => <Thumb key={`${at} ${link.slice(-40)}`} link={link} at={at} open={open} remove={remove && (() => remove(at))} />)}
    </div>
  );
}

const EMPTY = { images: {} as Images, kind: "bug", priority: "p2", area: "", summary: "", description: "", steps: "", expected: "", actual: "", place: "" };
/** What is being written stays while the panel is closed. */
let kept = EMPTY;

export function Issues({ where, onClose }: { where: { tab: string; project?: string }; onClose: () => void }) {
  const [board, setBoard] = useState<Board>();
  const [shown, setShown] = useState("");
  const [filter, setFilter] = useState("");
  const [closed, setClosed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState(kept);
  const [edit, setEdit] = useState<Edit>();
  const [environment, setEnvironment] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editImages, setEditImages] = useState<Images>({});
  const [big, setBig] = useState("");
  const [fetching, setFetching] = useState(false);
  const [now, setNow] = useState(Date.now());
  const every = useSettings().used["issues.autoFetch"];
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setBig("");
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big]);
  const addImage = (field: string, url: string) =>
    edit ? setEditImages((m) => ({ ...m, [field]: [...(m[field] ?? []), url] })) : setDraft((d) => ({ ...d, images: { ...d.images, [field]: [...(d.images[field] ?? []), url] } }));
  const dropImage = (field: string, at: number) => {
    const without = (m: Images) => ({ ...m, [field]: (m[field] ?? []).filter((_, i) => i !== at) });
    edit ? setEditImages(without) : setDraft((d) => ({ ...d, images: without(d.images) }));
  };
  const joined = (value: string, images: string[] = []) => [value.trim(), ...images.map((url) => `![](${url})`)].filter(Boolean).join("\n\n");
  kept = draft;

  const read = useCallback(async (fetch: boolean) => {
    if (fetch) setFetching(true);
    try {
      setBoard(await api.issues(fetch));
      setNow(Date.now());
    } catch (e) {
      setError(String(e));
    }
    if (fetch) setFetching(false);
  }, []);
  useEffect(() => {
    void api.environment().then(setEnvironment, () => {});
  }, []);
  useEffect(() => {
    // What was read last shows at once; the repository is asked after.
    void read(false).then(() => (every === "off" ? undefined : read(true)));
    if (every === "off") return;
    const again = () => void read(true);
    const timer = setInterval(again, Number(every) * 60_000);
    window.addEventListener("online", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", again);
    };
  }, [read, every]);

  const picked = useCallback((place?: string) => {
    if (place) setDraft((d) => ({ ...d, place }));
    setPicking(false);
  }, []);
  const bug = draft.kind === "bug";
  const area = draft.area || areaOf(where.tab);
  const all = (board?.issues ?? []).map(parse);
  const waiting = (board?.waiting ?? []).map(parse);
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (list: Issue[]) => list.filter((i) => words.every((w) => `${i.id} ${i.summary} ${i.type} ${i.area} ${i.priority}`.toLowerCase().includes(w)));
  const isClosed = (i: Issue) => CLOSED.includes(i.status);
  const open = matching(all.filter((i) => !isClosed(i))).sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id));
  const done = matching(all.filter(isClosed)).sort((a, b) => b.id.localeCompare(a.id));
  const one = [...waiting, ...all].find((i) => i.path === shown);

  const show = (path: string) => (setShown(path), setEdit(undefined), setNote(""), setError(""));
  const create = async () => {
    if (!draft.summary.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const filed = await api.createIssue({ ...draft, area,
        description: joined(draft.description, draft.images.description), steps: joined(draft.steps, draft.images.steps),
        expected: joined(draft.expected, draft.images.expected), actual: joined(draft.actual, draft.images.actual), tab: where.tab, project: where.project ?? "" } satisfies Draft);
      setDraft(EMPTY);
      await read(false);
      setShown(filed.path);
      setNote(filed.id ? `Sent as #${filed.id} to the issues branch.` : "It could not be sent. It is kept here and sent later.");
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  };
  const startEdit = (i: Issue) => {
    const section = (title: string) => i.sections.find(([name]) => name === title)?.[1] ?? "";
    setNote("");
    setError("");
    const names: [string, string][] = [["description", "Description"], ["steps", "Steps to reproduce"], ["expected", "Expected"], ["actual", "Actual"]];
    setEditImages(Object.fromEntries(names.map(([key, title]) => [key, imagesIn(section(title))])));
    setEdit({
      path: i.path, base: i.text, kind: i.type, status: i.status, priority: i.priority, area: i.area, summary: i.summary, resolution: i.resolution,
      description: textIn(section("Description")), steps: textIn(section("Steps to reproduce")), expected: textIn(section("Expected")), actual: textIn(section("Actual")),
    });
  };
  const save = async () => {
    if (!edit?.summary.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api.updateIssue({ ...edit,
        description: joined(edit.description, editImages.description), steps: joined(edit.steps, editImages.steps),
        expected: joined(edit.expected, editImages.expected), actual: joined(edit.actual, editImages.actual) });
      await read(false);
      setShown(saved.path);
      setEdit(undefined);
      setNote(saved.id ? "Saved to the issues branch." : "Saved. It is still waiting to be sent.");
    } catch (e) {
      setError(String(e));
      // Shows what is there now, for the case that it changed meanwhile.
      await read(true);
    }
    setBusy(false);
  };
  const submitKey = (run: () => Promise<void>) => (e: Key) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run();
    }
  };

  const text = (field: "description" | "steps" | "expected" | "actual", title: string, value: string, set: (value: string) => void, hint = "", rows = 3) => {
    const images = (edit ? editImages : draft.images)[field] ?? [];
    return (
      <div className="box" onPaste={(e) => pasted(e, (url) => addImage(field, url))}>
        <label>
          {title}
          <textarea rows={rows} placeholder={hint} value={value} onChange={(e) => set(e.target.value)} />
        </label>
        <Thumbs list={images} open={setBig} remove={(at) => dropImage(field, at)} />
      </div>
    );
  };
  const priorities = (value: string, set: (value: string) => void) => (
    <div className="field-set">
      Priority
      <div className="prios">
        {PRIORITIES.map(([id]) => (
          <button type="button" key={id} aria-pressed={value === id} onClick={() => set(id)}><Priority p={id} named /></button>
        ))}
      </div>
    </div>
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
          <div className="foot dim small">
            <span className="from cut" title={board?.offline ?? undefined}>
              {icons.branch}
              {board ? `issues branch of ${board.repository}` : "Reading…"}
            </span>
            <span className="grow" />
            <span role="status" title={board?.fetched ? new Date(board.fetched).toLocaleString() : undefined}>
              {fetching ? "Fetching…" : !board?.fetched ? "Not fetched yet" : board.offline ? `Offline · ${clock(board.fetched)}` : `Fetched ${ago(board.fetched, now)}`}
            </span>
            <button className={fetching ? "refresh spin" : "refresh"} title="Refresh issues" aria-label="Refresh issues" disabled={fetching} onClick={() => void read(true)}>{icons.refresh}</button>
          </div>
          {board?.offline && <span className="dim small cut" title={board.offline}>{board.offline}</span>}
        </>
      )}
      {shown === "new" && (
        <form onSubmit={(e) => (e.preventDefault(), void create())} onKeyDown={submitKey(create)} onPaste={(e) => pasted(e, (url) => addImage("description", url))}>
          <div className="list">
            <label>Summary<input autoFocus placeholder="One line" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></label>
            <div className="two">
              {select("Type", draft.kind, ["bug", "feature"], (kind) => setDraft({ ...draft, kind }))}
              {select("Area", area, AREAS, (area) => setDraft({ ...draft, area }))}
            </div>
            {priorities(draft.priority, (priority) => setDraft({ ...draft, priority }))}
            <div className="field-set">
              Place
              <span className="row">
                <span className={draft.place ? "place grow" : "place grow dim"}>{draft.place || "Not set"}</span>
                <button type="button" className="pick" onClick={() => setPicking(true)}>Point at it</button>
              </span>
            </div>
            {text("description", "Description", draft.description, (description) => setDraft({ ...draft, description }), bug ? "What is wrong" : "What you want, and why", 4)}
            {bug && text("steps", "Steps to reproduce", draft.steps, (steps) => setDraft({ ...draft, steps }), "1.")}
            {text("expected", "Expected", draft.expected, (expected) => setDraft({ ...draft, expected }), "What should happen")}
            {bug && text("actual", "Actual", draft.actual, (actual) => setDraft({ ...draft, actual }), "What happens now")}
            <span className="dim small hint">{keys("Ctrl+V adds a screenshot to the box you are in.")}</span>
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
      {edit && (
        <form onSubmit={(e) => (e.preventDefault(), void save())} onKeyDown={submitKey(save)} onPaste={(e) => pasted(e, (url) => addImage("description", url))}>
          <div className="list">
            <label>Summary<input autoFocus value={edit.summary} onChange={(e) => setEdit({ ...edit, summary: e.target.value })} /></label>
            <div className="two">
              {select("Type", edit.kind, ["bug", "feature"], (kind) => setEdit({ ...edit, kind }))}
              {select("Area", edit.area, AREAS, (area) => setEdit({ ...edit, area }))}
            </div>
            {/* One that was not sent yet is always open. */}
            {edit.path.includes("/") && select("Status", edit.status, STATUSES, (status) => setEdit({ ...edit, status }))}
            {CLOSED.includes(edit.status) && (
              <label>Resolution<input placeholder={edit.status === "duplicate" ? "duplicate of 0001" : "PR #1"} value={edit.resolution} onChange={(e) => setEdit({ ...edit, resolution: e.target.value })} /></label>
            )}
            {priorities(edit.priority, (priority) => setEdit({ ...edit, priority }))}
            {text("description", "Description", edit.description, (description) => setEdit({ ...edit, description }), "", 4)}
            {edit.kind === "bug" && text("steps", "Steps to reproduce", edit.steps, (steps) => setEdit({ ...edit, steps }))}
            {text("expected", "Expected", edit.expected, (expected) => setEdit({ ...edit, expected }))}
            {edit.kind === "bug" && text("actual", "Actual", edit.actual, (actual) => setEdit({ ...edit, actual }))}
            <span className="dim small hint">{keys("Ctrl+V adds a screenshot to the box you are in.")}</span>
          </div>
          <div className="row">
            <span className="grow" />
            <button type="button" onClick={() => (setEdit(undefined), setError(""))}>Cancel</button>
            <button className="primary" disabled={!edit.summary.trim() || busy}>{busy ? "Saving…" : "Save Issue"}</button>
          </div>
        </form>
      )}
      {one && !edit && (
        <div className="list">
          {note && <div className="sent" role="status">{note}</div>}
          <h2>{one.summary} {one.id && <span className="dim">#{one.id}</span>}</h2>
          <span className="row dim">{one.type} · {one.status} · <Priority p={one.priority} named /> · {one.area}<span className="grow" /><button className="pick" onClick={() => startEdit(one)}>Edit</button></span>
          {one.sections.map(([title, value]) => <section key={title}><div className="heading">{title}</div>{textIn(value) && <p className="path">{textIn(value)}</p>}<Thumbs list={imagesIn(value)} open={setBig} /></section>)}
        </div>
      )}
      {big && <div className="big" role="dialog" aria-label="Image" onClick={() => setBig("")}><img src={big} alt="" /></div>}
      {picking && <Picker done={picked} />}
    </aside>
  );
}
