/** The project's scripts, edited here. Saving makes a commit. */
import { keys } from "./keys";
import { EditorView } from "@codemirror/view";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Snapshot, type Sources } from "./api";
import { setup } from "./code/editor";
import "./code.css";
import { icons } from "./icons";

/** In front of the name of a tool that all projects share. */
const SHARED = "shared/";

/** What was typed and not saved yet, by project and file. It stays while you look at other tabs. */
const drafts = new Map<string, string>();

const NEW = `import { action } from "tierra";

export default action({
  name: "My action",
  run({ parts, ui }) {
    ui.message(\`\${parts.length} parts\`);
  },
});
`;

type Props = { open: Snapshot; onSave: (name: string, text: string | null) => Promise<boolean>; onError: (why: string) => void };

export function Code({ open, onSave, onError }: Props) {
  const [sources, setSources] = useState<Sources>();
  const [picked, setPicked] = useState<string>();
  const [naming, setNaming] = useState("");
  const [forAll, setForAll] = useState(false);
  const [, setTyped] = useState(0);
  /** Counts up when the editor has to take the text from the disk again. */
  const [reset, setReset] = useState(0);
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

  const save = async () => {
    if (!file || !changed) return;
    const saved = text!;
    if (!(await onSave(file.name, saved))) return;
    if (drafts.get(key(file.name)) === saved) drafts.delete(key(file.name));
    await load();
  };
  const create = async () => {
    const typed = naming.trim().endsWith(".ts") ? naming.trim() : `${naming.trim()}.ts`;
    const name = forAll ? SHARED + typed : typed;
    if (files.some((f) => f.name === name)) return onError(`there is already a script “${name}”`);
    if (!(await onSave(name, NEW))) return;
    setNaming("");
    await load();
    setPicked(name);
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
      <aside className="side card">
        <h2>Scripts</h2>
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
        <button onClick={() => void api.startScripts(open.id).then(load, (e) => onError(String(e)))}>{icons.plus}Add example scripts</button>
        <p className="dim path">{file?.name.startsWith(SHARED) ? sources?.tools : `${open.path}/scripts`}</p>
      </aside>
      <section className="code card">
        {file ? (
          <>
            <div className="row bar">
              <span className="grow cut">{file.name}{changed && " •"}</span>
              <button className="primary" title={keys("Ctrl+S")} disabled={!changed} onClick={() => void save()}>Save</button>
              <button disabled={!changed} onClick={() => (drafts.delete(key(file.name)), setReset((n) => n + 1))}>Discard</button>
            </div>
            <Editor
              key={`${key(file.name)} ${reset}`}
              file={file.name}
              start={text!}
              files={() => all.current}
              onChange={(next) => {
                if (next === file.text) drafts.delete(key(file.name));
                else drafts.set(key(file.name), next);
                all.current[file.name] = next;
                setTyped((n) => n + 1);
              }}
              onSave={() => void save()}
            />
          </>
        ) : (
          <p className="dim bar">Add the examples, or make a new script.</p>
        )}
      </section>
    </>
  );
}

type EditorProps = { file: string; start: string; files: () => Record<string, string>; onChange: (text: string) => void; onSave: () => void };

function Editor(props: EditorProps) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(undefined);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    view.current = new EditorView({
      parent: box.current!,
      doc: latest.current.start,
      extensions: setup({
        file: latest.current.file,
        files: () => latest.current.files(),
        onChange: (text) => latest.current.onChange(text),
        onSave: () => latest.current.onSave(),
      }),
    });
    return () => view.current!.destroy();
  }, []);
  return <div className="editor" ref={box} />;
}
