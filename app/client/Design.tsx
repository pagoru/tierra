/** Parts, their features, and everything that can be changed about them. */
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Act } from "./App";
import { api, type Edges, type Extrude, type Feature, type Part, type Snapshot, type View } from "./api";
import { icons } from "./icons";
import { ViewsContext } from "./Overlay";
import { PartMenu, useScripts, type At, type Start } from "./Scripts";
import { shownOf } from "./scene";
import { setting } from "./settings/store";
import { Sketch } from "./Sketch";
import { Choice, Diameter, Field, Length } from "./ui";
import { useUnits, type units } from "./units";
import { View3D } from "./View3D";

const COLORS = ["#e8a21c", "#6fa8d6", "#a5c261", "#b58ac9", "#e5786f", "#c9ccd1"];
const EDGES: [Edges, string][] = [["vertical", "Vertical"], ["top", "Top"], ["bottom", "Bottom"], ["all", "All"]];

const NEW: { name: string; feature: Plain }[] = [
  { name: "Hole", feature: { kind: "hole", x: "0", y: "0", diameter: "5" } },
  { name: "Fillet", feature: { kind: "fillet", edges: "vertical", radius: "2" } },
  { name: "Chamfer", feature: { kind: "chamfer", edges: "top", size: "1" } },
  { name: "Shell", feature: { kind: "shell", open: "top", thickness: "2" } },
];

type Plain = Exclude<Feature, Extrude | { kind: "script" }>;

function title(f: Feature) {
  if (f.kind === "extrude") return f.cut ? "Cut" : "Extrude";
  return f.kind === "script" ? f.name : NEW.find((n) => n.feature.kind === f.kind)!.name;
}

function summary(f: Feature, u: ReturnType<typeof units>) {
  switch (f.kind) {
    case "extrude": return u.typed(f.depth);
    case "hole": return u.round(f.diameter);
    case "fillet": return `${u.typed(f.radius)}, ${f.edges}`;
    case "chamfer": return `${u.typed(f.size)}, ${f.edges}`;
    case "shell": return u.typed(f.thickness);
    case "script": return f.file;
  }
}

/** The sketch that is open: of a new part, a new feature, or feature `index` of a part. */
type Sketching = { part?: Part; index?: number };

type Props = { open: Snapshot; act: Act; goto?: { part: string }; onSketching: (on: boolean) => void; start: Start; onError: (why: string) => void };

export function Design({ open, act, goto, onSketching, start: run, onError }: Props) {
  const { document } = open;
  const [picked, setPicked] = useState<string>();
  // Chosen in the search.
  useEffect(() => void (goto && setPicked(goto.part)), [goto]);
  const [hidden, setHidden] = useState(new Set<string>());
  const [sketching, setSketching] = useState<Sketching>();
  const [menu, setMenu] = useState<At>();
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const shown = useMemo(() => shownOf(document, open.parts, hidden, picked), [document, open.parts, hidden, picked]);
  const part = document.parts.find((p) => p.id === picked);
  const view = open.parts.find((v) => v.id === picked);

  // A new part is picked as soon as it is there.
  const count = document.parts.length;
  const [before, setBefore] = useState(count);
  if (count !== before) {
    setBefore(count);
    if (count === before + 1) setPicked(document.parts[count - 1].id);
  }

  // Another branch or an older change can take away what the sketch belongs to.
  const { hash } = open.position;
  useEffect(() => setSketching(undefined), [hash]);
  const busy = !!sketching;
  useEffect(() => {
    onSketching(busy);
    return () => onSketching(false);
  }, [busy, onSketching]);

  if (sketching) {
    const { part: of, index } = sketching;
    const old = index === undefined ? undefined : of?.features[index];
    const start: Extrude = old?.kind === "extrude" ? old : { kind: "extrude", shapes: [], from: "0", depth: "10", cut: false };
    return (
      <Sketch
        title={!of ? "New part" : old ? `${title(old)} of ${of.name}` : `New sketch on ${of.name}`}
        start={start}
        variables={document.variables}
        outline={of && open.parts.find((v) => v.id === of.id)?.mesh?.lines}
        canCut={!!of && index !== 0}
        onCancel={() => setSketching(undefined)}
        onDone={async (feature) => {
          const done = await act(
            !of
              ? { do: "addPart", name: `Part ${count + 1}`, material: setting("parts.material"), color: COLORS[count % COLORS.length], feature }
              : index === undefined ? { do: "addFeature", part: of.id, feature } : { do: "setFeature", part: of.id, index, feature },
          );
          if (done) setSketching(undefined);
          return done;
        }}
      />
    );
  }

  return (
    <>
      <aside className="side card">
        <div className="row"><h2 className="grow">Parts</h2><button onClick={() => setSketching({})}>{icons.plus}New part</button></div>
        {document.parts.map((p) => {
          const failed = open.parts.find((v) => v.id === p.id)?.failure;
          const off = hidden.has(p.id);
          return (
            <div
              key={p.id}
              className={p.id === picked ? "item on" : "item"}
              onContextMenu={(e) => {
                e.preventDefault();
                setPicked(p.id);
                setMenu({ x: e.clientX, y: e.clientY, part: p.id });
              }}
            >
              <button className="grow" title={failed?.why} onClick={() => setPicked(p.id)}>
                <span className="swatch" style={{ background: p.color }} />
                <span className="cut">{p.name}</span>
                {failed && <span className="bad">Error</span>}
              </button>
              <button
                title={off ? "Show" : "Hide"}
                aria-label={`${off ? "Show" : "Hide"} ${p.name}`}
                onClick={() => setHidden((all) => {
                  const next = new Set(all);
                  if (!next.delete(p.id)) next.add(p.id);
                  return next;
                })}
              >
                {off ? icons.eyeOff : icons.eye}
              </button>
            </div>
          );
        })}
        {!count && <p className="dim">No parts yet. Start one with a sketch.</p>}
        <VariableList variables={document.variables} act={act} />
      </aside>
      {menu && <PartMenu key={`${menu.part} ${menu.x} ${menu.y}`} id={open.id} at={menu} start={run} close={closeMenu} onError={onError} />}
      <View3D shown={shown} onPick={setPicked} hint={count ? "Click a part to select it. Drag to orbit, right-drag to pan." : "Your parts show up here."} />
      <aside className="side right card">
        {part && view
          ? <Inspector key={part.id} part={part} view={view} act={act} onSketch={(index) => setSketching({ part, index })} />
          : <ProjectForm open={open} act={act} />}
      </aside>
    </>
  );
}

function VariableList({ variables, act }: { variables: Record<string, string>; act: Act }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  return (
    <>
      <h2 className="next">Variables</h2>
      {Object.entries(variables).map(([n, v]) => (
        <div className="row" key={n}>
          <div className="grow"><Length label={n} value={v} onCommit={(value) => void act({ do: "setVariable", name: n, value })} /></div>
          <button title={`Delete ${n}`} aria-label={`Delete ${n}`} onClick={() => void act({ do: "removeVariable", name: n })}>{icons.close}</button>
        </div>
      ))}
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          if (name in variables) return setName("");
          void act({ do: "setVariable", name, value }).then((done) => done && (setName(""), setValue("")));
        }}
      >
        <input aria-label="Variable name" placeholder="rod" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="Variable value" placeholder="8" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} />
        <button disabled={!name.trim() || !value.trim()}>Add</button>
      </form>
      <p className="dim">Use them in any size, like rod + 0.2.</p>
    </>
  );
}

function ProjectForm({ open, act }: { open: Snapshot; act: Act }) {
  const u = useUnits();
  const { name, description } = open.document;
  const mass = open.parts.reduce((sum, p) => sum + p.mass, 0);
  return (
    <>
      <h2>Project</h2>
      <Field wide label="Name" value={name} onCommit={(name) => void act({ do: "describe", name, description })} />
      <Field wide label="Description" value={description} onCommit={(description) => void act({ do: "describe", name, description })} />
      <Fact name="Total mass, solid" value={u.mass(mass)} />
      <p className="dim path">{open.path}</p>
      <p className="dim">Select a part to change it.</p>
    </>
  );
}

const Fact = ({ name, value }: { name: string; value: string }) => <div className="fact"><span>{name}</span><span className="dim">{value}</span></div>;

function Inspector({ part, view, act, onSketch }: { part: Part; view: View; act: Act; onSketch: (index?: number) => void }) {
  const u = useUnits();
  const [step, setStep] = useState<number>();
  const [adding, setAdding] = useState<Feature>();
  const scripted = useContext(ViewsContext);
  const scripts = useScripts("feature", scripted?.id, scripted?.hash);
  const [materials, setMaterials] = useState<[string, number][]>([]);
  useEffect(() => void api.materials().then(setMaterials), []);
  const id = part.id;
  const askScript = (file: string, index: number | null, values: Record<string, string> = {}) => {
    const found = scripts.find((s) => s.file === file);
    if (!found || !scripted) return;
    const run = (typed: Record<string, string>) => scripted.feature(id, index, file, typed);
    if (!found.params.length) return void run({});
    const params = found.params.map((p) => ({ ...p, start: values[p.name] ?? p.start }));
    scripted.ask({ action: { kind: "action", name: found.name, where: "part", params, enabled: true, path: [] }, run });
  };
  return (
    <>
      <Field wide label="Name" value={part.name} onCommit={(name) => void act({ do: "renamePart", part: id, name })} />
      <Choice
        label="Material"
        value={part.material}
        options={(materials.length ? materials.map((m) => m[0]) : [part.material]).map((m) => [m, m] as const)}
        onChange={(material) => void act({ do: "setMaterial", part: id, material })}
      />
      <Color value={part.color} onCommit={(color) => void act({ do: "setColor", part: id, color })} />

      <h2 className="next">Features</h2>
      {part.features.map((f, i) => {
        const failed = view.failure?.feature === i ? view.failure.why : undefined;
        const after = view.failure?.feature != null && i > view.failure.feature;
        return (
          <div key={i}>
            <div className={step === i ? "item on" : "item"}>
              <button className={after ? "grow off" : "grow"} onClick={() => (setAdding(undefined), f.kind === "extrude" ? onSketch(i) : f.kind === "script" ? askScript(f.file, i, f.values) : setStep(step === i ? undefined : i))}>
                <span className="grow">{title(f)}</span>
                <span className={failed ? "bad" : "dim"}>{failed ? "Error" : after ? "Not built" : summary(f, u)}</span>
              </button>
              {i > 0 && <button title="Delete" aria-label={`Delete ${title(f)}`} onClick={() => (setStep(undefined), void act({ do: "removeFeature", part: id, index: i }))}>{icons.close}</button>}
            </div>
            {failed && <p className="bad">{failed}</p>}
            {step === i && f.kind !== "extrude" && f.kind !== "script" && <FeatureForm feature={f} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} />}
          </div>
        );
      })}
      {view.failure?.feature === null && <p className="bad">{view.failure.why}</p>}
      <div className="tools">
        <button onClick={() => onSketch()}>+ Sketch</button>
        {scripts.map((s) => <button key={s.file} onClick={() => (setStep(undefined), setAdding(undefined), askScript(s.file, null))}>+ {s.name}</button>)}
        {NEW.map((n) => <button key={n.name} aria-pressed={adding?.kind === n.feature.kind} onClick={() => (setStep(undefined), setAdding(n.feature))}>+ {n.name}</button>)}
      </div>
      {adding && adding.kind !== "extrude" && adding.kind !== "script" && (
        <>
          <FeatureForm feature={adding} onChange={setAdding} />
          <div className="row">
            <button className="primary" onClick={() => void act({ do: "addFeature", part: id, feature: adding }).then((done) => done && setAdding(undefined))}>Add {title(adding).toLowerCase()}</button>
            <button onClick={() => setAdding(undefined)}>Cancel</button>
          </div>
        </>
      )}

      <h2 className="next">Measured</h2>
      <Fact name="Size" value={u.size(view.size)} />
      <Fact name="Volume" value={u.volume(view.volume)} />
      <Fact name="Mass, solid" value={u.mass(view.mass)} />
      <button className="danger" onClick={() => void act({ do: "removePart", part: id })}>Delete part</button>
    </>
  );
}

/** The picker sends every color on the way, so only the last one is saved. */
function Color({ value, onCommit }: { value: string; onCommit: (color: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onCommit(draft), 500);
    return () => clearTimeout(timer);
  });
  return <label className="field"><span>Color</span><input type="color" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>;
}

function FeatureForm({ feature: f, onChange }: { feature: Plain; onChange: (feature: Plain) => void }) {
  const edges = (value: Edges, set: (edges: Edges) => void) => <Choice label="Edges" value={value} options={EDGES} onChange={set} />;
  switch (f.kind) {
    case "hole":
      return (
        <div className="form">
          <Diameter value={f.diameter} onCommit={(diameter) => onChange({ ...f, diameter })} />
          <Length label="Center X" value={f.x} onCommit={(x) => onChange({ ...f, x })} />
          <Length label="Center Y" value={f.y} onCommit={(y) => onChange({ ...f, y })} />
        </div>
      );
    case "fillet":
      return (
        <div className="form">
          {edges(f.edges, (edges) => onChange({ ...f, edges }))}
          <Length label="Radius" value={f.radius} onCommit={(radius) => onChange({ ...f, radius })} />
        </div>
      );
    case "chamfer":
      return (
        <div className="form">
          {edges(f.edges, (edges) => onChange({ ...f, edges }))}
          <Length label="Size" value={f.size} onCommit={(size) => onChange({ ...f, size })} />
        </div>
      );
    case "shell":
      return (
        <div className="form">
          <Choice label="Open side" value={f.open} options={[["top", "Top"], ["bottom", "Bottom"]]} onChange={(open) => onChange({ ...f, open })} />
          <Length label="Wall thickness" value={f.thickness} onCommit={(thickness) => onChange({ ...f, thickness })} />
        </div>
      );
  }
}
