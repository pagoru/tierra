/** Parts, their features, and everything that can be changed about them. */
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Act } from "./App";
import { api, type Command, type Document, type Edges, type Extrude as Shaped, type Feature, type Part, type Preview, type ProfileExtrude, type Sketch as Drawing, type Snapshot, type View } from "./api";
import { DepthArrow } from "./design/DepthArrow";
import { DesignTools } from "./design/DesignTools";
import { Extrude, type Setup } from "./design/Extrude";
import { anchor, holds, profiles, regionsOf, sketchSpace, underOf, type Pick } from "./design/pick";
import { icons } from "./icons";
import { ViewsContext } from "./Overlay";
import { PartMenu, useScripts, type At, type Start } from "./Scripts";
import { shownOf, type Hit, type Picking } from "./scene";
import { setting } from "./settings/store";
import { Sketch } from "./Sketch";
import { faceSpace, inSpace, wires } from "./sketch/model";
import { blank, Sketcher } from "./sketch/Sketcher";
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

type Plain = Extract<Feature, { kind: "hole" | "fillet" | "chamfer" | "shell" }>;
const plain = (f: Feature): f is Plain => NEW.some((n) => n.feature.kind === f.kind);

function title(f: Feature) {
  if (f.kind === "extrude" || f.kind === "sketchExtrude") return f.cut ? "Cut" : "Extrude";
  if (f.kind === "profileExtrude") return f.op === "remove" ? "Cut" : f.op === "intersect" ? "Intersect" : "Extrude";
  if (f.kind === "join") return "Merge";
  return f.kind === "script" ? f.name : NEW.find((n) => n.feature.kind === f.kind)!.name;
}

function summary(f: Feature, u: ReturnType<typeof units>) {
  switch (f.kind) {
    case "extrude": case "sketchExtrude": return u.typed(f.depth);
    case "profileExtrude": return f.through ? "Through all" : u.typed(f.depth);
    case "join": return `${f.features.length} steps`;
    case "hole": return u.round(f.diameter);
    case "fillet": return `${u.typed(f.radius)}, ${f.edges}`;
    case "chamfer": return `${u.typed(f.size)}, ${f.edges}`;
    case "shell": return u.typed(f.thickness);
    case "script": return f.file;
  }
}

/** The shapes of an older extrude feature, open to change. */
type Shapes = { part: Part; index: number };

type Props = { open: Snapshot; act: Act; goto?: { part: string }; onSketching: (on: boolean) => void; start: Start; onError: (why: string) => void };

export function Design({ open, act, goto, onSketching, start: run, onError }: Props) {
  const { document } = open;
  const u = useUnits();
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
  /** Regions and faces that an extrude would take. */
  const [picks, setPicks] = useState<Pick[]>([]);
  const [setup, setSetup] = useState<Setup>();
  const [preview, setPreview] = useState<Preview & { of: string }>();
  /** The parts from before anything was made from the sketch being drawn. */
  const [original, setOriginal] = useState<[Document, View[]]>();
  const sketches = document.sketches ?? [];
  const sketch = sketches.find((k) => k.id === chosen);
  const [menu, setMenu] = useState<At>();
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const shown = useMemo(() => shownOf(document, open.parts, hidden, picked), [document, open.parts, hidden, picked]);
  const part = document.parts.find((p) => p.id === picked);
  const visible = useMemo(() => (document.sketches ?? []).filter((k) => !hidden.has(k.id) || k.id === chosen), [document.sketches, hidden, chosen]);
  const lines = useMemo(() => visible.map((k) => ({ points: wires(k, sketchSpace(k, open.parts)), on: k.id === chosen })), [visible, chosen, open.parts]);
  const regions = useMemo(() => visible.flatMap(regionsOf), [visible]);

  const extrude = setup && picks.length ? setup : undefined;
  const into = !!extrude && (extrude.op === "remove" || extrude.op === "intersect");
  const onFace = picks.some((p) => p.kind === "face" || !!sketches.find((k) => k.id === p.sketch)?.on);
  const reverse = setup?.reverse ?? (into && onFace);
  const hits = preview?.hits ?? [];
  const scope = setup?.all ? hits : (setup?.scope?.filter((id) => hits.includes(id)) ?? (hits.length === 1 ? hits : []));
  const command: Command | undefined = extrude && {
    do: "extrude",
    profiles: profiles(picks),
    op: extrude.op,
    scope: extrude.op === "new" ? [] : scope,
    depth: extrude.depth,
    reverse,
    through: extrude.through,
    name: `Part ${document.parts.length + 1}`,
    material: setting("parts.material"),
    color: COLORS[document.parts.length % COLORS.length],
  };
  const asked = command ? JSON.stringify(command) : "";
  useEffect(() => {
    if (!asked) return setPreview(undefined);
    let old = false;
    const timer = setTimeout(
      () => void api.tryOut(open.id, JSON.parse(asked) as Command).then((p) => !old && setPreview({ ...p, of: asked }), (e) => onError(String(e))),
      60,
    );
    return () => ((old = true), clearTimeout(timer));
  }, [asked, open.id, open.position.hash, onError]);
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
  useEffect(() => (setShapes(undefined), setDrawing(undefined), setPlacing(false), setPicks([]), setSetup(undefined)), [hash]);
  const editing = drawing?.id;
  useEffect(() => {
    setOriginal(undefined);
    if (editing) void api.without(open.id, editing).then(setOriginal, (e) => onError(String(e)));
  }, [editing, open.id, onError]);
  const busy = !!shapes || !!drawing;
  useEffect(() => {
    onSketching(busy);
    return () => onSketching(false);
  }, [busy, onSketching]);

  const stop = () => (setSetup(undefined), setPicks([]));
  const ready = !!command && preview?.of === asked && !preview.error && (command.do !== "extrude" || command.op === "new" || command.scope.length > 0);
  const accept = async () => {
    if (!ready || !(await act(command!))) return;
    setHidden((all) => new Set([...all, ...picks.flatMap((p) => (p.kind === "face" ? [] : [p.sketch]))]));
    setChosen(undefined);
    stop();
  };
  const startExtrude = () => {
    setPlacing(false);
    // A picked sketch stands for all of its regions.
    if (!picks.length && chosen) setPicks([{ kind: "sketch", sketch: chosen }]);
    setSetup((s) => s ?? { op: "new", all: false, depth: "10", through: false });
  };
  const startSketch = () => (stop(), setPlacing(true), setChosen(undefined), setPicked(undefined));
  const edit = (k: Drawing) => (stop(), setPlacing(false), setDrawing(k));
  const draw = (on: Drawing) => (setPlacing(false), setDrawing(on));

    useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== "checkbox";
      if (busy || typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.shiftKey && e.key.toLowerCase() === "e") startExtrude();
      else if (e.shiftKey && e.key.toLowerCase() === "s") startSketch();
      else if (e.key === "Escape") (stop(), setPlacing(false));
      else if (e.key === "Enter" && setup && !(e.target instanceof HTMLButtonElement)) void accept();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const regionOf = (pick: Pick) => regions.find((r) => pick.kind === "region" && r.sketch === pick.sketch && holds(r, pick.at));
  const name = (pick: Pick) => {
    if (pick.kind === "face") return `Face of ${document.parts.find((p) => p.id === pick.ref.part)?.name}`;
    const of = sketches.find((k) => k.id === pick.sketch)?.name;
    return pick.kind === "sketch" ? `${of}` : `Region of ${of}`;
  };
  const same = (a: Pick, b: Pick) => {
    if (a.kind === "region" && b.kind === "region") return regionOf(a)?.key === regionOf(b)?.key;
    if (a.kind === "face" && b.kind === "face") {
      return a.ref.part === b.ref.part && Math.abs(a.ref.offset - b.ref.offset) < 1e-6 && a.ref.normal.every((v, i) => Math.abs(v - b.ref.normal[i]) < 1e-6);
    }
    return false;
  };
  const toggle = (pick: Pick) =>
    setPicks((all) => {
      const rest = all.filter((p) => !same(p, pick) && !(pick.kind === "region" && p.kind === "sketch" && p.sketch === pick.sketch));
      return all.some((p) => same(p, pick)) ? rest : [...rest, pick];
    });

  const onHit = (hit: Hit | undefined) => {
    if (placing) {
      if (hit?.kind === "plane") draw(blank(hit.plane));
      else if (hit?.kind === "face") {
        const { part: of, normal, offset } = hit.ref;
        draw({ ...blank("top"), on: { part: of, normal, ...faceSpace(normal, offset) } });
      }
      return;
    }
    if (hit?.kind === "region") {
      const found = regions.find((r) => r.key === hit.key)!;
      toggle({ kind: "region", sketch: found.sketch, at: found.hint });
      setChosen(found.sketch);
      setPicked(undefined);
    } else if (hit?.kind === "face") {
      toggle({ kind: "face", ref: hit.ref });
      if (!setup) (setPicked(hit.ref.part), setChosen(undefined));
    } else if (!setup) {
      setPicks([]);
      setChosen(undefined);
      setPicked(hit?.kind === "part" ? hit.part : undefined);
    }
  };

  const picking: Picking = {
    planes: placing,
    regions: placing
      ? []
      : regions.map((r) => {
          const space = sketchSpace(sketches.find((k) => k.id === r.sketch)!, open.parts);
          const on = picks.some((p) => (p.kind === "sketch" && p.sketch === r.sketch) || regionOf(p) === r);
          return { key: r.key, on, loops: [r.outer, ...r.holes].map((l) => l.map((p) => inSpace(space, p))) };
        }),
    faces: picks.flatMap((p) => (p.kind === "face" ? [p.ref] : [])),
    base: extrude ? shownOf(document, open.parts, hidden) : undefined,
    onHit,
    onDouble: (hit) => {
      const found = hit.kind === "region" && sketches.find((k) => k.id === regions.find((r) => r.key === hit.key)?.sketch);
      if (found && !setup) edit(found);
    },
    label: (hit) => {
      if (hit.kind === "plane") return `${hit.plane[0].toUpperCase() + hit.plane.slice(1)} plane`;
      if (hit.kind === "region") return `Region of ${sketches.find((k) => k.id === regions.find((r) => r.key === hit.key)?.sketch)?.name}`;
      const of = document.parts.find((p) => p.id === (hit.kind === "face" ? hit.ref.part : hit.part))?.name;
      return hit.kind === "face" ? `Face of ${of}` : `${of}`;
    },
  };

  if (drawing) {
    return (
      <Sketcher
        key={drawing.id}
        start={drawing}
        under={(final) => {
          const [doc, views] = final || !original ? [document, open.parts] : original;
          return underOf(drawing, doc, views, hidden);
        }}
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
    const old = of.features[index] as Shaped;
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

  const first = extrude && anchor(picks[0], sketches, open.parts);
  const distance = extrude ? Number(extrude.depth) || 0 : 0;
  const previewed = extrude && preview && !preview.error ? shownOf(preview.document, preview.parts, hidden) : undefined;
  let why = "";
  if (extrude && preview?.of === asked) {
    if (extrude.op !== "new" && !hits.length) why = `Nothing to ${{ add: "add to", remove: "remove from", intersect: "intersect with", new: "" }[extrude.op]}. Flip the direction or change the depth.`;
    else if (extrude.op !== "new" && !scope.length) why = "Pick the parts in the merge scope.";
    else why = preview.error ?? "";
  }

  return (
    <div className="sketcher">
      <DesignTools onSketch={startSketch} onExtrude={startExtrude} placing={placing} extruding={!!setup} />
      <div className="sketching">
      <aside className="side card">
        <h2>Sketches</h2>
        {sketches.map((k) => (
          <div key={k.id} className={k.id === chosen ? "item on" : "item"}>
            <button className="grow" onClick={(e) => (e.detail === 2 ? edit(k) : (stop(), setChosen(k.id), setPicked(undefined), setPlacing(false)))}><span className="cut">{k.name}</span></button>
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
        shown={previewed ?? shown}
        sketches={lines}
        onPick={pickPart}
        picking={picking}
        over={
          first && extrude
            ? (viewport) => (
                <DepthArrow
                  key={picks[0].kind}
                  viewport={viewport}
                  at={first.at}
                  way={first.way}
                  depth={reverse ? -distance : distance}
                  fixed={extrude.through}
                  text={extrude.depth}
                  onDrag={(mm) => setSetup((s) => s && { ...s, depth: String(Math.abs(mm) || u.snap), reverse: mm < 0 })}
                  onType={(depth) => setSetup((s) => s && { ...s, depth })}
                  onAccept={() => void accept()}
                  onCancel={stop}
                />
              )
            : undefined
        }
        hint={placing ? "Click a plane or a flat face to draw on." : count || many ? "Click a region or a face to pick it. Drag to orbit, right-drag to pan." : "Your sketches and parts show up here."}
      />
      <aside className="side right card">
        {setup ? (
          <Extrude
            setup={setup}
            set={(change) => setSetup((s) => s && { ...s, ...change })}
            rows={picks.map(name)}
            onDrop={(row) => setPicks((all) => all.filter((_, i) => i !== row))}
            parts={document.parts}
            hits={hits}
            scope={scope}
            reverse={reverse}
            error={why}
            ready={ready}
            onAccept={() => void accept()}
            onCancel={stop}
          />
        ) : placing ? (
          <>
            <h2>New sketch</h2>
            <p className="dim">Pick a plane or a flat face of a part: click it in the view, or pick a plane here.</p>
            {(["top", "front", "right"] as const).map((p) => <button key={p} onClick={() => draw(blank(p))}>{p[0].toUpperCase() + p.slice(1)} plane</button>)}
            <button onClick={() => setPlacing(false)}>Cancel</button>
          </>
        ) : sketch ? (
          <SketchPanel key={sketch.id} sketch={sketch} act={act} onEdit={() => edit(sketch)} onExtrude={startExtrude} picked={picks.map(name)} />
        ) : part && view ? (
          <Inspector key={part.id} part={part} view={view} act={act} sketches={sketches} onShapes={(index) => setShapes({ part, index })} onDraw={setDrawing} />
        ) : (
          <ProjectForm open={open} act={act} />
        )}
      </aside>
      </div>
    </div>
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

type PanelProps = { sketch: Drawing; act: Act; onEdit: () => void; onExtrude: () => void; picked: string[] };

/** What can be done with a picked sketch. */
function SketchPanel({ sketch, act, onEdit, onExtrude, picked }: PanelProps) {
  return (
    <>
      <Field wide label="Name" value={sketch.name} onCommit={(name) => void act({ do: "setSketch", sketch: { ...sketch, name } })} />
      <Fact name="Plane" value={sketch.on ? "Face of a part" : sketch.plane[0].toUpperCase() + sketch.plane.slice(1)} />
      <button onClick={onEdit}>Edit sketch</button>
      {picked.length > 0 && <p className="dim">Picked: {picked.join(", ")}</p>}
      <button className="primary" onClick={onExtrude}>Extrude</button>
      <button className="danger" onClick={() => void act({ do: "removeSketch", sketch: sketch.id })}>Delete sketch</button>
    </>
  );
}

type InspectorProps = { part: Part; view: View; act: Act; sketches: Drawing[]; onShapes: (index: number) => void; onDraw: (sketch: Drawing) => void };

function Inspector({ part, view, act, sketches, onShapes, onDraw }: InspectorProps) {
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
              <button className={after ? "grow off" : "grow"} onClick={() => (setAdding(undefined), f.kind === "extrude" ? onShapes(i) : f.kind === "script" ? askScript(f.file, i, f.values) : setStep(step === i ? undefined : i))}>
                <span className="grow">{title(f)}</span>
                <span className={failed ? "bad" : "dim"}>{failed ? "Error" : after ? "Not built" : summary(f, u)}</span>
              </button>
              {i > 0 && <button title="Delete" aria-label={`Delete ${title(f)}`} onClick={() => (setStep(undefined), void act({ do: "removeFeature", part: id, index: i }))}>{icons.close}</button>}
            </div>
            {failed && <p className="bad">{failed}</p>}
            {step === i && plain(f) && <FeatureForm feature={f} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} />}
            {step === i && f.kind === "profileExtrude" && <ProfileForm feature={f} sketches={sketches} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} onDraw={onDraw} />}
            {step === i && f.kind === "sketchExtrude" && (
              <div className="form">
                <Length label="Depth" value={f.depth} onCommit={(depth) => void act({ do: "setFeature", part: id, index: i, feature: { ...f, depth } })} />
                <Length label="Starts at" value={f.from} onCommit={(from) => void act({ do: "setFeature", part: id, index: i, feature: { ...f, from } })} />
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
      {adding && plain(adding) && (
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

function ProfileForm({ feature: f, sketches, onChange, onDraw }: { feature: ProfileExtrude; sketches: Drawing[]; onChange: (f: ProfileExtrude) => void; onDraw: (sketch: Drawing) => void }) {
  const check = (label: string, value: boolean, key: "through" | "reverse") => (
    <label className="check"><input type="checkbox" checked={value} onChange={(e) => onChange({ ...f, [key]: e.target.checked })} />{label}</label>
  );
  return (
    <div className="form">
      {check("Through all", !!f.through, "through")}
      {!f.through && <Length label="Depth" value={f.depth} onCommit={(depth) => onChange({ ...f, depth })} />}
      {check("Opposite direction", !!f.reverse, "reverse")}
      {sketches.filter((k) => f.profiles.some((p) => p.kind === "sketch" && p.sketch === k.id)).map((k) => <button key={k.id} onClick={() => onDraw(k)}>Edit {k.name}</button>)}
    </div>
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
