/** The Scripting tab: the project's scripts, edited here. Saving makes a commit. */
import { keys, MAC } from "./keys";
import { snippet } from "@codemirror/autocomplete";
import { openSearchPanel } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Snapshot, type Sources } from "./api";
import "./brisa/editor/completionPanel.css";
import type { Span, Symbol } from "./code/check.worker";
import { createEditor, format, type Options, type Problem } from "./code/editor";
import { ask } from "./code/service";
import { API, TEMPLATES } from "./code/templates";
import "./code/vars.css";
import "./scripting.css";
import { icons } from "./icons";
import { Browser } from "./ui";

/** In front of the name of a tool that all projects share. */
const SHARED = "shared/";

/** What was typed and not saved yet, by project and file. It stays while you look at other tabs. */
const drafts = new Map<string, string>();

type Props = { open: Snapshot; onSave: (name: string, text: string | null) => Promise<boolean>; onError: (why: string) => void };

export function Scripting({ open, onSave, onError }: Props) {
  const [sources, setSources] = useState<Sources>();
  const [picked, setPicked] = useState<string>();
  const [naming, setNaming] = useState("");
  const [forAll, setForAll] = useState(false);
  const [, setTyped] = useState(0);
  /** Counts up when the editor has to take the text from the disk again. */
  const [reset, setReset] = useState(0);
  const editor = useRef<EditorView>(undefined);
  const [at, setAt] = useState([1, 1]);
  const [problems, setProblems] = useState<Problem[]>([]);
  /** Shown in place of the problems until another file is opened. */
  const [usages, setUsages] = useState<Span[]>();
  const [outline, setOutline] = useState<Symbol[]>([]);
  /** Where to put the caret once the file it is in has opened. */
  const [jump, setJump] = useState<Span>();
  const [renaming, setRenaming] = useState<{ name: string; spots: { from: number; to: number }[]; x: number; y: number }>();
  const [calls, setCalls] = useState(true);
  const [search, setSearch] = useState("");
  const key = (name: string) => (name.startsWith(SHARED) ? name : `${open.id}/${name}`);

  const load = useCallback(() => api.scriptSources(open.id).then(setSources, (e) => onError(String(e))), [open.id, onError]);
  useEffect(() => void load(), [load, open.position.hash]);
  // A script may have been saved in another editor.
  useEffect(() => {
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const files = sources?.files ?? [];
  const file = files.find((f) => f.name === picked) ?? files[0];
  const text = file && (drafts.get(key(file.name)) ?? file.text);
  const changed = !!file && text !== file.text;

  /** For the checks: every script as it is now, and the types. */
  const all = useRef<Record<string, string>>({});
  all.current = Object.fromEntries(files.map((f) => [f.name, drafts.get(key(f.name)) ?? f.text]));
  if (sources) all.current["tierra.d.ts"] = sources.types;

  // Another version, branch or editor can change a file that nothing was typed into.
  const onDisk = useRef<{ name: string; text: string }>(undefined);
  useEffect(() => {
    const before = onDisk.current;
    onDisk.current = file && { name: file.name, text: file.text };
    if (before && file && before.name === file.name && before.text !== file.text && !drafts.has(key(file.name))) setReset((n) => n + 1);
  });

  useEffect(() => (setProblems([]), setUsages(undefined), setRenaming(undefined)), [file?.name, reset]);
  useEffect(() => {
    if (!file || !sources) return setOutline([]);
    const timer = setTimeout(() => void ask("outline", all.current, file.name).then(setOutline), 300);
    return () => clearTimeout(timer);
  }, [file?.name, text, sources]);

  const go = (from: number, to = from) => {
    editor.current?.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
    editor.current?.focus();
  };
  const goTo = (span: Span) => {
    if (span.file === file?.name) return go(span.from, span.to);
    if (!files.some((f) => f.name === span.file)) return setNote(`Defined in ${span.file}, line ${span.line}: ${span.code}`);
    setJump(span);
    setPicked(span.file);
  };
  const [note, setNote] = useState("");
  useEffect(() => {
    if (jump && jump.file === file?.name) (go(jump.from, jump.to), setJump(undefined));
  }, [jump, file?.name]);

  const rename = async (view: EditorView) => {
    const pos = view.state.selection.main.head;
    const found = await ask("rename", all.current, file!.name, pos);
    if (!found) return setNote("This name cannot be renamed");
    const box = view.coordsAtPos(found.from);
    if (box) setRenaming({ name: found.name, spots: found.spots, x: box.left, y: box.bottom + 4 });
  };

  const save = async () => {
    if (!file || !changed) return;
    const saved = text!;
    if (!(await onSave(file.name, saved))) return;
    if (drafts.get(key(file.name)) === saved) drafts.delete(key(file.name));
    await load();
  };
  /** A name of the kind `my-action.ts` that no file has yet. */
  const free = (kind: string) => {
    const name = (n: number) => `my-${kind.toLowerCase()}${n > 1 ? `-${n}` : ""}.ts`;
    let n = 1;
    while (files.some((f) => f.name === (forAll ? SHARED : "") + name(n))) n++;
    return name(n);
  };
  const add = async (name: string, start: string) => {
    if (!(await onSave(name, start))) return;
    await load();
    setPicked(name);
  };
  const create = async () => {
    const typed = naming.trim().endsWith(".ts") ? naming.trim() : `${naming.trim()}.ts`;
    const name = forAll ? SHARED + typed : typed;
    if (files.some((f) => f.name === name)) return onError(`there is already a script “${name}”`);
    setNaming("");
    await add(name, TEMPLATES.Action!);
  };
  const remove = async (name: string) => {
    if (!(await onSave(name, null))) return;
    drafts.delete(key(name));
    await load();
  };

  const item = (f: Sources["files"][number]) => {
    const name = f.name.replace(SHARED, "");
    return (
      <div key={f.name} className={f.name === file?.name ? "item on" : "item"}>
        <button className="grow" onClick={() => setPicked(f.name)}>
          <span className="cut">{name}</span>
          {drafts.has(key(f.name)) && <span className="dim">not saved</span>}
        </button>
        <button title="Delete" aria-label={`Delete ${name}`} onClick={() => void remove(f.name)}>{icons.close}</button>
      </div>
    );
  };

  return (
    <>
      <Browser title="Scripts">
        {files.filter((f) => !f.name.startsWith(SHARED)).map(item)}
        {files.some((f) => f.name.startsWith(SHARED)) && <h2>All projects</h2>}
        {files.filter((f) => f.name.startsWith(SHARED)).map(item)}
        {sources && !files.length && <p className="dim">No scripts yet.</p>}
        <form className="inline" onSubmit={(e) => (e.preventDefault(), void create())}>
          <input aria-label="New script name" placeholder="my-script" spellCheck={false} value={naming} onChange={(e) => setNaming(e.target.value)} />
          <button disabled={!naming.trim()}>New</button>
        </form>
        {sources?.tools && (
          <label className="check">
            <input type="checkbox" checked={forAll} onChange={(e) => setForAll(e.target.checked)} />
            For all projects
          </label>
        )}
        <div className="kinds">
          {Object.entries(TEMPLATES).map(([kind, start]) => (
            <button key={kind} title={`New ${kind.toLowerCase()} script`} onClick={() => void add((forAll ? SHARED : "") + free(kind), start)}>{kind}</button>
          ))}
        </div>
        <button onClick={() => void api.startScripts(open.id).then(load, (e) => onError(String(e)))}>{icons.plus}Add example scripts</button>
        <p className="dim path">{file?.name.startsWith(SHARED) ? sources?.tools : `${open.path}/scripts`}</p>
        {outline.length > 0 && <h2>Outline</h2>}
        <div className="outline">
          {outline.map((s) => (
            <button key={`${s.at} ${s.name}`} style={{ paddingLeft: 8 + s.depth * 12 }} onClick={() => go(s.at)}>
              <i className={s.kind}>{/function|method/.test(s.kind) ? "f" : s.kind === "property" ? "p" : "c"}</i>
              <span className="cut">{s.name}</span>
            </button>
          ))}
        </div>
      </Browser>
      <section className="scripting card">
        {file ? (
          <>
            <div className="row bar">
              <span className="grow cut">{file.name}{changed && " •"}</span>
              <button title={MAC ? "⌥⌘L or ⇧⌥F" : "Ctrl+Alt+L or Shift+Alt+F"} onClick={() => format(editor.current!, { file: file.name, files: () => all.current })}>Format</button>
              <button title={keys("Ctrl+F")} onClick={() => openSearchPanel(editor.current!)}>Find</button>
              <button aria-pressed={calls} onClick={() => setCalls((v) => !v)}>API</button>
              <button className="primary" title={keys("Ctrl+S")} disabled={!changed} onClick={() => void save()}>Save</button>
              <button disabled={!changed} onClick={() => (drafts.delete(key(file.name)), setReset((n) => n + 1))}>Discard</button>
            </div>
            <Editor
              key={`${key(file.name)} ${reset}`}
              editor={editor}
              file={file.name}
              start={text!}
              files={() => all.current}
              onChange={(next) => {
                if (next === file.text) drafts.delete(key(file.name));
                else drafts.set(key(file.name), next);
                all.current[file.name] = next;
                setUsages(undefined);
                setTyped((n) => n + 1);
              }}
              onSave={() => void save()}
              onCursor={(line, column) => setAt([line, column])}
              onProblems={setProblems}
              onDefinition={goTo}
              onUsages={setUsages}
              onRename={(view) => void rename(view)}
            />
            {(usages ? usages.length : problems.length) > 0 && (
              <div className="problems">
                {usages
                  ? usages.map((u) => <button key={`${u.file} ${u.from}`} onClick={() => goTo(u)}><b className="use">{u.file}:{u.line}</b><span className="cut">{u.code}</span></button>)
                  : problems.map((p, i) => <button key={i} onClick={() => go(p.from)}><b>{file.name}:{p.line}</b><span className="cut">{p.message}</span></button>)}
              </div>
            )}
            <div className="status">
              <span>{problems.length ? `${problems.length} problem${problems.length > 1 ? "s" : ""}` : "No problems"}</span>
              {usages && <button onClick={() => setUsages(undefined)}>{usages.length} usages, close</button>}
              <span className="grow cut">{note || "F12 definition · Alt+F7 usages · F2 rename"}</span>
              <span>{at[0]}:{at[1]}</span>
              <span>TypeScript</span>
            </div>
          </>
        ) : (
          <p className="dim bar">Add the examples, or make a new script.</p>
        )}
      </section>
      {calls && file && (
        <aside className="side card calls">
          <h2>Insert from the API</h2>
          <input aria-label="Search the API" placeholder="Search" spellCheck={false} value={search} onChange={(e) => setSearch(e.target.value)} />
          {API.filter(([name, , does]) => `${name} ${does}`.toLowerCase().includes(search.toLowerCase())).map(([name, code, does]) => (
            <button
              key={name}
              onClick={() => {
                const view = editor.current!;
                const { from, to } = view.state.selection.main;
                snippet(code)(view, null, from, to);
                view.focus();
              }}
            >
              <code>{name}</code>
              <small className="dim">{does}</small>
            </button>
          ))}
        </aside>
      )}
      {renaming && (
        <form
          className="rename"
          style={{ left: renaming.x, top: renaming.y }}
          onSubmit={(e) => {
            e.preventDefault();
            const to = new FormData(e.currentTarget).get("name") as string;
            editor.current?.dispatch({ changes: renaming.spots.map((s) => ({ ...s, insert: to })), userEvent: "input" });
            setRenaming(undefined);
            editor.current?.focus();
          }}
        >
          <input name="name" aria-label="New name" autoFocus spellCheck={false} defaultValue={renaming.name} onFocus={(e) => e.target.select()} onBlur={() => setRenaming(undefined)} onKeyDown={(e) => e.key === "Escape" && (setRenaming(undefined), editor.current?.focus())} />
        </form>
      )}
    </>
  );
}

type EditorProps = Options & { start: string; editor: { current?: EditorView } };

function Editor(props: EditorProps) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const made = createEditor(box.current!, latest.current.start, {
      file: latest.current.file,
      files: () => latest.current.files(),
      onChange: (text) => latest.current.onChange(text),
      onSave: () => latest.current.onSave(),
      onCursor: (line, column) => latest.current.onCursor(line, column),
      onProblems: (problems) => latest.current.onProblems(problems),
      onDefinition: (found) => latest.current.onDefinition(found),
      onUsages: (found) => latest.current.onUsages(found),
      onRename: (view) => latest.current.onRename(view),
    });
    latest.current.editor.current = made.view;
    return () => {
      latest.current.editor.current = undefined;
      made.destroy();
    };
  }, []);
  return <div className="editor" ref={box} />;
}
