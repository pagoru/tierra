/** Parts, their features, and everything that can be changed about them. */
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Act } from "./App";
import { api, type Edges, type Extrude, type Feature, type Part, type Plane, type Sketch as Drawing, type SketchExtrude, type Snapshot, type View } from "./api";
import { icons } from "./icons";
import { ViewsContext } from "./Overlay";
import { PartMenu, useScripts, type At, type Start } from "./Scripts";
import { shownOf } from "./scene";
import { setting } from "./settings/store";
import { Sketch } from "./Sketch";
import { wires } from "./sketch/model";
import { blank, Sketcher } from "./sketch/Sketcher";
import { Choice, Field, number } from "./ui";
import { View3D } from "./View3D";

const COLORS = ["#e8a21c", "#6fa8d6", "#a5c261", "#b58ac9", "#e5786f", "#c9ccd1"];
const EDGES: [Edges, string][] = [["vertical", "Vertical"], ["top", "Top"], ["bottom", "Bottom"], ["all", "All"]];

const NEW: { name: string; feature: Plain }[] = [
  { name: "Hole", feature: { kind: "hole", x: "0", y: "0", diameter: "5" } },
  { name: "Fillet", feature: { kind: "fillet", edges: "vertical", radius: "2" } },
  { name: "Chamfer", feature: { kind: "chamfer", edges: "top", size: "1" } },
  { name: "Shell", feature: { kind: "shell", open: "top", thickness: "2" } },
];

type Plain = Exclude<Feature, Extrude | SketchExtrude | { kind: "script" }>;

function title(f: Feature) {
  if (f.kind === "extrude" || f.kind === "sketchExtrude") return f.cut ? "Cut" : "Extrude";
  return f.kind === "script" ? f.name : NEW.find((n) => n.feature.kind === f.kind)!.name;
}

function summary(f: Feature) {
  switch (f.kind) {
    case "extrude": case "sketchExtrude": return `${f.depth} mm`;
    case "hole": return `⌀ ${f.diameter} mm`;
    case "fillet": return `${f.radius} mm, ${f.edges}`;
    case "chamfer": return `${f.size} mm, ${f.edges}`;
    case "shell": return `${f.thickness} mm`;
    case "script": return f.file;
  }
}

/** The shapes of an older extrude feature, open to change. */
type Shapes = { part: Part; index: number };

type Props = { open: Snapshot; act: Act; goto?: { part: string }; onSketching: (on: boolean) => void; start: Start; onError: (why: string) => void };

export function Design({ open, act, goto, onSketching, start: run, onError }: Props) {
  const { document } = open;
  const [picked, setPicked] = useState<string>();
  // Chosen in the search.
  useEffect(() => void (goto && setPicked(goto.part)), [goto]);
  const [hidden, setHidden] = useState(new Set<string>());
  const [shapes, setShapes] = useState<Shapes>();
  /** The sketch being drawn. */
  const [drawing, setDrawing] = useState<Drawing>();
  /** A new sketch waits for its plane. */
  const [placing, setPlacing] = useState(false);
  /** The picked sketch. */
  const [chosen, setChosen] = useState<string>();
  const sketches = document.sketches ?? [];
  const sketch = sketches.find((k) => k.id === chosen);
  const [menu, setMenu] = useState<At>();
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const shown = useMemo(() => shownOf(document, open.parts, hidden, picked), [document, open.parts, hidden, picked]);
  const part = document.parts.find((p) => p.id === picked);
  const lines = useMemo(
    () => (document.sketches ?? []).filter((k) => !hidden.has(k.id) || k.id === chosen).map((k) => ({ points: wires(k), on: k.id === chosen })),
    [document.sketches, hidden, chosen],
  );
  const view = open.parts.find((v) => v.id === picked);

  // A new part is picked as soon as it is there.
  const count = document.parts.length;
  const [before, setBefore] = useState(count);
  if (count !== before) {
    setBefore(count);
    if (count === before + 1) setPicked(document.parts[count - 1].id);
  }

  const many = sketches.length;
  const [had, setHad] = useState(many);
  if (many !== had) {
    setHad(many);
    if (many === had + 1) setChosen(sketches[many - 1].id);
  }

  // Another branch or an older change can take away what the sketch belongs to.
  const { hash } = open.position;
  useEffect(() => (setShapes(undefined), setDrawing(undefined), setPlacing(false)), [hash]);
  const busy = !!shapes || !!drawing;
  useEffect(() => {
    onSketching(busy);
    return () => onSketching(false);
  }, [busy, onSketching]);

  if (drawing) {
    return (
      <Sketcher
        key={drawing.id}
        start={drawing}
        onCancel={() => setDrawing(undefined)}
        onDone={async (next) => {
          const done = await act(next.id ? { do: "setSketch", sketch: next } : { do: "addSketch", sketch: next });
          if (done) setDrawing(undefined);
          return done;
        }}
      />
    );
  }

  if (shapes) {
    const { part: of, index } = shapes;
    const old = of.features[index] as Extrude;
    return (
      <Sketch
        title={`${title(old)} of ${of.name}`}
        start={old}
        variables={document.variables}
        outline={open.parts.find((v) => v.id === of.id)?.mesh?.lines}
        canCut={index !== 0}
        onCancel={() => setShapes(undefined)}
        onDone={async (feature) => {
          const done = await act({ do: "setFeature", part: of.id, index, feature });
          if (done) setShapes(undefined);
          return done;
        }}
      />
    );
  }

  const pickPart = (id: string | undefined) => (setPicked(id), setChosen(undefined));
  const draw = (plane: Plane) => (setPlacing(false), setDrawing(blank(plane)));
  const flip = (id: string) =>
    setHidden((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const eye = (id: string, name: string) => (
    <button title={hidden.has(id) ? "Show" : "Hide"} aria-label={`${hidden.has(id) ? "Show" : "Hide"} ${name}`} onClick={() => flip(id)}>
      {hidden.has(id) ? icons.eyeOff : icons.eye}
    </button>
  );

  return (
    <>
      <aside className="side card">
        <div className="row"><h2 className="grow">Sketches</h2><button onClick={() => (setPlacing(true), setChosen(undefined), setPicked(undefined))}>{icons.plus}Sketch</button></div>
        {sketches.map((k) => (
          <div key={k.id} className={k.id === chosen ? "item on" : "item"}>
            <button className="grow" onClick={() => (setChosen(k.id), setPicked(undefined), setPlacing(false))}><span className="cut">{k.name}</span></button>
            {eye(k.id, k.name)}
          </div>
        ))}
        {!many && <p className="dim">No sketches yet.</p>}
        <h2 className="next">Parts</h2>
        {document.parts.map((p) => {
          const failed = open.parts.find((v) => v.id === p.id)?.failure;
          return (
            <div
              key={p.id}
              className={p.id === picked ? "item on" : "item"}
              onContextMenu={(e) => {
                e.preventDefault();
                pickPart(p.id);
                setMenu({ x: e.clientX, y: e.clientY, part: p.id });
              }}
            >
              <button className="grow" title={failed?.why} onClick={() => (pickPart(p.id), setPlacing(false))}>
                <span className="swatch" style={{ background: p.color }} />
                <span className="cut">{p.name}</span>
                {failed && <span className="bad">Error</span>}
              </button>
              {eye(p.id, p.name)}
            </div>
          );
        })}
        {!count && <p className="dim">Extrude a sketch to get a part.</p>}
        <VariableList variables={document.variables} act={act} />
      </aside>
      {menu && <PartMenu key={`${menu.part} ${menu.x} ${menu.y}`} id={open.id} at={menu} start={run} close={closeMenu} onError={onError} />}
      <View3D
        shown={shown}
        sketches={lines}
        onPick={pickPart}
        onPlane={placing ? draw : undefined}
        hint={placing ? "Click the plane to draw on." : count || many ? "Click a part to select it. Drag to orbit, right-drag to pan." : "Your sketches and parts show up here."}
      />
      <aside className="side right card">
        {placing ? (
          <>
            <h2>New sketch</h2>
            <p className="dim">Pick the plane to draw on: click it in the view, or here.</p>
            {(["top", "front", "right"] as const).map((p) => <button key={p} onClick={() => draw(p)}>{p[0].toUpperCase() + p.slice(1)} plane</button>)}
            <button onClick={() => setPlacing(false)}>Cancel</button>
          </>
        ) : sketch ? (
          <SketchPanel
            key={sketch.id}
            sketch={sketch}
            parts={document.parts}
            act={act}
            onEdit={() => setDrawing(sketch)}
            onExtruded={() => (setHidden((all) => new Set(all).add(sketch.id)), setChosen(undefined))}
            newPart={{ name: `Part ${count + 1}`, material: setting("parts.material"), color: COLORS[count % COLORS.length] }}
          />
        ) : part && view ? (
          <Inspector key={part.id} part={part} view={view} act={act} sketches={sketches} onShapes={(index) => setShapes({ part, index })} onDraw={setDrawing} />
        ) : (
          <ProjectForm open={open} act={act} />
        )}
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
          <div className="grow"><Field label={n} unit="mm" value={v} onCommit={(value) => void act({ do: "setVariable", name: n, value })} /></div>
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
  const { name, description } = open.document;
  const mass = open.parts.reduce((sum, p) => sum + p.mass, 0);
  return (
    <>
      <h2>Project</h2>
      <Field wide label="Name" value={name} onCommit={(name) => void act({ do: "describe", name, description })} />
      <Field wide label="Description" value={description} onCommit={(description) => void act({ do: "describe", name, description })} />
      <Fact name="Total mass, solid" value={`${number(mass)} g`} />
      <p className="dim path">{open.path}</p>
      <p className="dim">Select a part to change it.</p>
    </>
  );
}

const Fact = ({ name, value }: { name: string; value: string }) => <div className="fact"><span>{name}</span><span className="dim">{value}</span></div>;

type PanelProps = {
  sketch: Drawing;
  parts: Part[];
  act: Act;
  onEdit: () => void;
  onExtruded: () => void;
  newPart: { name: string; material: string; color: string };
};

/** What can be done with a picked sketch. */
function SketchPanel({ sketch, parts, act, onEdit, onExtruded, newPart }: PanelProps) {
  const [depth, setDepth] = useState("10");
  const [from, setFrom] = useState("0");
  const [into, setInto] = useState("new");
  const extrude = async () => {
    const [kind, part] = into.split(":");
    const feature: SketchExtrude = { kind: "sketchExtrude", sketch: sketch.id, from, depth, cut: kind === "cut" };
    if (await act(part ? { do: "addFeature", part, feature } : { do: "addPart", ...newPart, feature })) onExtruded();
  };
  return (
    <>
      <Field wide label="Name" value={sketch.name} onCommit={(name) => void act({ do: "setSketch", sketch: { ...sketch, name } })} />
      <Fact name="Plane" value={sketch.plane[0].toUpperCase() + sketch.plane.slice(1)} />
      <button onClick={onEdit}>Edit sketch</button>
      <h2 className="next">Extrude</h2>
      <Field label="Depth" unit="mm" value={depth} onCommit={setDepth} />
      <Field label="Starts at" unit="mm" value={from} onCommit={setFrom} />
      <Choice label="Into" value={into} options={[["new", "A new part"], ...parts.flatMap((p) => [[`add:${p.id}`, `Add to ${p.name}`], [`cut:${p.id}`, `Cut from ${p.name}`]] as const)]} onChange={setInto} />
      <button className="primary" onClick={() => void extrude()}>Extrude</button>
      <button className="danger" onClick={() => void act({ do: "removeSketch", sketch: sketch.id })}>Delete sketch</button>
    </>
  );
}

type InspectorProps = { part: Part; view: View; act: Act; sketches: Drawing[]; onShapes: (index: number) => void; onDraw: (sketch: Drawing) => void };

function Inspector({ part, view, act, sketches, onShapes, onDraw }: InspectorProps) {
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
              <button className={after ? "grow off" : "grow"} onClick={() => (setAdding(undefined), f.kind === "extrude" ? onShapes(i) : f.kind === "script" ? askScript(f.file, i, f.values) : setStep(step === i ? undefined : i))}>
                <span className="grow">{title(f)}</span>
                <span className={failed ? "bad" : "dim"}>{failed ? "Error" : after ? "Not built" : summary(f)}</span>
              </button>
              {i > 0 && <button title="Delete" aria-label={`Delete ${title(f)}`} onClick={() => (setStep(undefined), void act({ do: "removeFeature", part: id, index: i }))}>{icons.close}</button>}
            </div>
            {failed && <p className="bad">{failed}</p>}
            {step === i && f.kind !== "extrude" && f.kind !== "sketchExtrude" && f.kind !== "script" && <FeatureForm feature={f} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} />}
            {step === i && f.kind === "sketchExtrude" && (
              <div className="form">
                <Field label="Depth" unit="mm" value={f.depth} onCommit={(depth) => void act({ do: "setFeature", part: id, index: i, feature: { ...f, depth } })} />
                <Field label="Starts at" unit="mm" value={f.from} onCommit={(from) => void act({ do: "setFeature", part: id, index: i, feature: { ...f, from } })} />
                {sketches.filter((k) => k.id === f.sketch).map((k) => <button key={k.id} onClick={() => onDraw(k)}>Edit {k.name}</button>)}
              </div>
            )}
          </div>
        );
      })}
      {view.failure?.feature === null && <p className="bad">{view.failure.why}</p>}
      <div className="tools">
        {scripts.map((s) => <button key={s.file} onClick={() => (setStep(undefined), setAdding(undefined), askScript(s.file, null))}>+ {s.name}</button>)}
        {NEW.map((n) => <button key={n.name} aria-pressed={adding?.kind === n.feature.kind} onClick={() => (setStep(undefined), setAdding(n.feature))}>+ {n.name}</button>)}
      </div>
      {adding && adding.kind !== "extrude" && adding.kind !== "sketchExtrude" && adding.kind !== "script" && (
        <>
          <FeatureForm feature={adding} onChange={setAdding} />
          <div className="row">
            <button className="primary" onClick={() => void act({ do: "addFeature", part: id, feature: adding }).then((done) => done && setAdding(undefined))}>Add {title(adding).toLowerCase()}</button>
            <button onClick={() => setAdding(undefined)}>Cancel</button>
          </div>
        </>
      )}

      <h2 className="next">Measured</h2>
      <Fact name="Size" value={view.size.map((n) => number(n, 3)).join(" × ") + " mm"} />
      <Fact name="Volume" value={`${number(view.volume, 3)} mm³`} />
      <Fact name="Mass, solid" value={`${number(view.mass)} g`} />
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
          <Field label="Diameter" unit="mm" value={f.diameter} onCommit={(diameter) => onChange({ ...f, diameter })} />
          <Field label="Center X" unit="mm" value={f.x} onCommit={(x) => onChange({ ...f, x })} />
          <Field label="Center Y" unit="mm" value={f.y} onCommit={(y) => onChange({ ...f, y })} />
        </div>
      );
    case "fillet":
      return (
        <div className="form">
          {edges(f.edges, (edges) => onChange({ ...f, edges }))}
          <Field label="Radius" unit="mm" value={f.radius} onCommit={(radius) => onChange({ ...f, radius })} />
        </div>
      );
    case "chamfer":
      return (
        <div className="form">
          {edges(f.edges, (edges) => onChange({ ...f, edges }))}
          <Field label="Size" unit="mm" value={f.size} onCommit={(size) => onChange({ ...f, size })} />
        </div>
      );
    case "shell":
      return (
        <div className="form">
          <Choice label="Open side" value={f.open} options={[["top", "Top"], ["bottom", "Bottom"]]} onChange={(open) => onChange({ ...f, open })} />
          <Field label="Wall thickness" unit="mm" value={f.thickness} onCommit={(thickness) => onChange({ ...f, thickness })} />
        </div>
      );
  }
}
