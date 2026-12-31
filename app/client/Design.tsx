/** Parts, their features, and everything that can be changed about them. */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Act } from "./App";
import { api, type Body, type Command, type Document, type Edges, type Extrude as Shaped, type FaceRef, type Feature, type Node, type Op, type Part, type Picture, type Preview, type Reference, type Sketch as Drawing, type Snapshot, type Source, type View } from "./api";
import { askText, askYes, menuFor, openMenu, type Item } from "./ContextMenu";
import { PartList } from "./design/PartList";
import { chosenParts, filed, find, freeId, freeName, movedOut, outlineOf, renamed, unpacked } from "./design/outline";
import { Construct } from "./design/Construct";
import { blankBody, complete, FABRICATION, fabrication, picking as withPick, TOOLS as BODY_TOOLS } from "./design/constructTools";
import { DepthArrow } from "./design/DepthArrow";
import { DesignTools } from "./design/DesignTools";
import { Triad } from "./design/Triad";
import { featureOf, ModifyPanel, Options, plain, TOOL_OF, TOOLS, type Kind as Finishing, type Modify, type Picked, type Tool } from "./design/Modify";
import { blankSetup, featureOf as madeOf, KINDS, missing, setupOf, type Kind, type Setup } from "./design/make";
import { MakePanel } from "./design/MakePanel";
import { axisAt, commandOf, given as shapePick, pivotOf, ShapePanel, shaping, snapAt, snapsOf, type Shaping, type ShapeTool } from "./design/Shapes";
import { anchor, holds, regionsOf, sketchSpace, underOf, type Pick } from "./design/pick";
import { icons } from "./icons";
import { ViewsContext } from "./Overlay";
import { partItems, useScripts, type Start } from "./Scripts";
import { shownOf, type Shown, type EdgeAt, type Hit, type Picking, type Viewport } from "./scene";
import { setting } from "./settings/store";
import { Sketch } from "./Sketch";
import { faceSpace, inSpace, wires } from "./sketch/model";
import { blank, Sketcher } from "./sketch/Sketcher";
import { Browser, Choice, Field, Length } from "./ui";
import { useUnits, type units } from "./units";
import type { Side } from "./view/camera";
import { View3D } from "./View3D";
import { corners, measured, PictureHandles, PictureList, PicturePanel, read, type Opened } from "./design/References";

const COLORS = ["#e8a21c", "#6fa8d6", "#a5c261", "#b58ac9", "#e5786f", "#c9ccd1"];
const EDGES: [Edges, string][] = [["vertical", "Vertical"], ["top", "Top"], ["bottom", "Bottom"], ["all", "All"]];

type Fabricated = Extract<Feature, { kind: "frame" | "endCap" | "gusset" | "sheetMetal" | "flange" | "jog" }>;
const NAMES = { frame: "Frame", endCap: "End cap", gusset: "Gusset", sheetMetal: "Sheet metal", flange: "Flange", jog: "Jog" };
const fabricated = (f: Feature): f is Fabricated => f.kind in NAMES;

const SIDES: [Side, string][] = [["isometric", "Isometric"], ["top", "Top"], ["bottom", "Bottom"], ["front", "Front"], ["back", "Back"], ["left", "Left"], ["right", "Right"]];
const PALETTE: [string, string][] = [["#e8a21c", "Amber"], ["#6fa8d6", "Blue"], ["#a5c261", "Green"], ["#b58ac9", "Purple"], ["#e5786f", "Red"], ["#c9ccd1", "Gray"]];
const PLANES = { top: [0, 0, 1], front: [0, -1, 0], right: [1, 0, 0] } as const;

function title(f: Feature) {
  if (f.kind === "revolve" || f.kind === "sweep" || f.kind === "loft" || f.kind === "thicken" || f.kind === "enclose" || f.kind === "rib") return KINDS[f.kind];
  if (f.kind === "pattern") return f.layout.kind === "mirror" ? "Mirror" : "Pattern";
  if (f.kind === "transform") return "Transform";
  if (f.kind === "copy") return "Copy";
  if (f.kind === "boolean") return "Boolean";
  if (f.kind === "split") return "Split";
  if (f.kind === "derived") return "Derived";
  if (f.kind === "extrude" || f.kind === "sketchExtrude") return f.cut ? "Cut" : "Extrude";
  if (f.kind === "profileExtrude") return f.op === "remove" ? "Cut" : f.op === "intersect" ? "Intersect" : "Extrude";
  if (f.kind === "join") return "Merge";
  if (fabricated(f)) return f.kind === "flange" && f.angle === "180" ? "Hem" : NAMES[f.kind];
  return f.kind === "script" ? f.name : TOOLS[TOOL_OF[f.kind]].name;
}

/** How many edges, faces or points were picked for it, in words. */
function picksOf(f: Finishing) {
  const count = (n: number, what: string) => (n ? [`${n} ${what}${n > 1 ? "s" : ""}`] : []);
  const faces = f.kind === "thread" ? 1 : f.kind === "blend" ? f.first.length + f.second.length : "faces" in f ? (f.faces?.length ?? 0) : 0;
  return [...count("points" in f && f.kind !== "holes" ? (f.points?.length ?? 0) : 0, "edge"), ...count(f.kind === "holes" ? f.points.length : 0, "point"), ...count(faces, "face")].join(", ");
}

/** The sketches that a feature is built from. */
function sketchesOf(f: Feature): string[] {
  if (f.kind === "sketchExtrude" || f.kind === "rib") return [f.sketch];
  const path = f.kind === "sweep" || f.kind === "loft" ? f.path : undefined;
  return [...("profiles" in f ? f.profiles.flatMap((p) => (p.kind === "sketch" ? [p.sketch] : [])) : []), ...(path?.kind === "sketch" ? [path.sketch] : [])];
}

function summary(f: Feature, u: ReturnType<typeof units>) {
  switch (f.kind) {
    case "extrude": case "sketchExtrude": return u.typed(f.depth);
    case "profileExtrude": return f.until ? `Up to ${f.until.kind}` : f.through ? "Through all" : u.typed(f.depth);
    case "revolve": return f.until ? `Up to ${f.until.kind}` : f.angle ? `${f.angle}°` : "Full";
    case "sweep": return "Along a path";
    case "loft": return `${f.profiles.length} profiles`;
    case "thicken": return u.typed(f.t1);
    case "enclose": return "";
    case "rib": return u.typed(f.thickness);
    case "join": return `${f.features.length} steps`;
    case "hole": return u.round(f.diameter);
    case "holes": return `${f.hole === "drilled" ? u.round(f.diameter) : f.size}, ${picksOf(f)}`;
    case "thread": return `Pitch ${u.typed(f.pitch)}`;
    case "fillet": return `${u.typed(f.radius)}, ${picksOf(f) || f.edges}`;
    case "chamfer": return `${u.typed(f.size)}, ${picksOf(f) || f.edges}`;
    case "shell": return u.typed(f.thickness);
    case "blend": case "modifyFillet": return u.typed(f.radius);
    case "draft": return `${f.angle}°`;
    case "moveFace": return f.by ? "Translate" : u.typed(f.distance);
    case "deleteFace": case "replaceFace": return picksOf(f);
    case "script": return f.file;
    case "frame": return `${u.typed(f.size)} ${f.profile}`;
    case "endCap": case "gusset": case "sheetMetal": return u.typed(f.thickness);
    case "flange": return `${u.typed(f.length)}, ${f.angle}°`;
    case "jog": return u.typed(f.offset);
    case "pattern": return f.layout.kind === "mirror" ? (f.of.length ? "Features" : "Part") : f.layout.kind;
    case "transform": return f.by.kind === "free" ? [...[f.by.x, f.by.y, f.by.z].map(u.show), ...[f.by.rx, f.by.ry, f.by.rz].flatMap((a, i) => (a === "0" ? [] : [`${"XYZ"[i]} ${a}°`]))].join(", ") : f.by.kind;
    case "copy": return "";
    case "boolean": return f.op;
    case "split": return f.back ? "Back" : "Front";
    case "derived": return f.source.project;
  }
}

/** A plane as a rectangle, a mate connector as its three axes. Pairs of points. */
function outline({ by, frame }: Reference): [number, number, number][] {
  if (!frame) return [];
  const { origin: o, x, normal: n } = frame;
  const y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  const at = (a: number, b: number, c = 0) => [0, 1, 2].map((i) => o[i] + x[i] * a + y[i] * b + n[i] * c) as [number, number, number];
  if (by.kind === "mate") return [at(0, 0), at(5, 0), at(0, 0), at(0, 3), at(0, 0), at(0, 0, 8)];
  const corners = [at(-30, -20), at(30, -20), at(30, 20), at(-30, 20)];
  return corners.flatMap((c, i) => [c, corners[(i + 1) % 4]]);
}

/** The shapes of an older extrude feature, open to change. */
type Shapes = { part: Part; index: number };

/** The parts in a tool's selection boxes are lit in the view. */
const lit = (shown: Shown[], ids: string[]) => shown.map((s) => ({ ...s, on: ids.includes(s.view.id) }));

type Props = {
  open: Snapshot;
  act: Act;
  addImage: (image: Picture, data: string) => Promise<boolean>;
  goto?: { part: string };
  onSketching: (on: boolean) => void;
  start: Start;
  onNote: (text: string) => void;
  onError: (why: string) => void;
};

export function Design({ open, act, addImage, goto, onSketching, start: run, onNote, onError }: Props) {
  const { document } = open;
  const u = useUnits();
  const [picked, setOne] = useState<string>();
  /** Folders, or several parts, picked in the list. Then no single part is. */
  const [group, setGroup] = useState<string[]>([]);
  const setPicked = useCallback((id: string | undefined) => (setOne(id), setGroup([])), []);
  // Chosen in the search.
  useEffect(() => void (goto && setPicked(goto.part)), [goto, setPicked]);
  const [hidden, setHidden] = useState(new Set<string>());
  const [shapes, setShapes] = useState<Shapes>();
  /** The sketch being drawn. */
  const [drawing, setDrawing] = useState<Drawing>();
  const [show, setShow] = useState({ model: true, final: false });
  const [toolSlot, setToolSlot] = useState<HTMLDivElement | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null);
  const [boardSlot, setBoardSlot] = useState<HTMLDivElement | null>(null);
  /** A new sketch waits for its plane. */
  const [placing, setPlacing] = useState(false);
  /** The picked sketch. */
  const [chosen, setChosen] = useState<string>();
  /** Regions and faces that an extrude would take. */
  const [picks, setPicks] = useState<Pick[]>([]);
  const [setup, setSetup] = useState<Setup>();
  const [modify, setModify] = useState<Modify>();
  /** The curve or surface being set up, and the field that clicks go to. */
  const [body, setBody] = useState<Body>();
  const [field, setField] = useState(0);
  const [shape, setShape] = useState<Shaping>();
  /** Edges picked before a tool is chosen, all of one part. */
  const [edges, setEdges] = useState<EdgeAt[]>([]);
  const [preview, setPreview] = useState<Preview & { of: string }>();
  /** The parts from before anything was made from the sketch being drawn. */
  const [original, setOriginal] = useState<[Document, View[]]>();
  const sketches = document.sketches ?? [];
  const [pictured, setPictured] = useState<string>();
  /** An image being added: first the file, then the plane. */
  const [adding, setAdding] = useState<Partial<Opened>>();
  /** The two points of a calibration. */
  const [marks, setMarks] = useState<[number, number][]>();
  /** The picked image as it is being dragged, before that is saved. */
  const [draft, setDraft] = useState<Picture>();
  const [unseen, setUnseen] = useState(new Set<string>());
  const [files, setFiles] = useState<Record<string, string>>({});
  const pictures = useMemo(() => (document.images ?? []).map((p) => (p.id === draft?.id ? draft : p)), [document.images, draft]);
  useEffect(() => setDraft(undefined), [document.images]);
  useEffect(() => {
    for (const { file } of document.images ?? []) {
      void api.image(open.id, file).then((url) => setFiles((all) => ({ ...all, [`${open.id}/${file}`]: url })), (e) => onError(String(e)));
    }
  }, [open.id, document.images?.map((p) => p.file).join(), onError]);
  const urlOf = (file: string) => files[`${open.id}/${file}`];
  const picture = pictures.find((p) => p.id === pictured);
  const images = useMemo(
    () => pictures.flatMap((p) => {
      const url = files[`${open.id}/${p.file}`];
      return url && !unseen.has(p.id) ? [{ ...p, url, opacity: p.opacity / 100, corners: corners(p, open.parts) }] : [];
    }),
    [pictures, files, unseen, open.id, open.parts],
  );
  /** Shows a change to the picked image; `save` makes it a change of the project. */
  const changeImage = (next: Partial<Picture>, save = true) => {
    if (!picture) return;
    const image = { ...picture, ...next };
    setDraft(image);
    if (save && JSON.stringify(image) !== JSON.stringify(document.images?.find((p) => p.id === image.id))) void act({ do: "setImage", image }).then((done) => done || setDraft(undefined));
  };
  const addImageStart = () => (stop(), setPlacing(false), setChosen(undefined), setPicked(undefined), setAdding({}));
  const openImage = (opened: Promise<Opened>) => void opened.then((found) => (addImageStart(), setAdding(found)), (e) => onError(String(e instanceof Error ? e.message : e)));
  const lay = async (on: Drawing) => {
    const { url, name, ratio } = adding as Opened;
    setAdding(undefined);
    const before = new Set(document.images?.map((p) => p.id));
    const image: Picture = { id: "", name, file: "", plane: on.plane, on: on.on, reference: on.reference, x: 0, y: 0, w: 100, ratio, angle: 0, opacity: 60, offset: 0, through: false, flipX: false, flipY: false, locked: false };
    if (!(await addImage(image, url))) return;
    // The new one has the next number.
    setPictured(`i${Math.max(0, ...[...before].map((id) => Number(id.slice(1)))) + 1}`);
    viewport.current?.normalTo(on.on ? on.on.normal : [...PLANES[on.plane]]);
  };
  const sketchOn = (p: Picture) => draw({ ...blank(p.plane), on: p.on, reference: p.reference });
  const showImage = (id: string, on: boolean) => setUnseen((all) => new Set(on ? [...all].filter((i) => i !== id) : [...all, id]));
  const removeImage = (id: string) => void act({ do: "removeImage", image: id }).then((done) => done && setPictured(undefined));
  const imageItems = (p: Picture): Item[] => [
    { heading: p.name },
    { label: "Rename…", run: () => void askText("Image name", p.name).then((name) => (name ? act({ do: "setImage", image: { ...p, name } }) : false)) },
    { label: "Sketch on this plane", run: () => sketchOn(p) },
    { label: unseen.has(p.id) ? "Show" : "Hide", run: () => showImage(p.id, unseen.has(p.id)) },
    "-",
    { label: "Delete", danger: true, run: () => removeImage(p.id) },
  ];
  // A picture can be dropped on the window or pasted.
  useEffect(() => {
    if (drawing) return;
    const paste = (e: ClipboardEvent) => {
      if (!e.clipboardData || (e.target as Element).closest?.("input, textarea, [contenteditable], .issues")) return;
      const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
      if (file) openImage(read(file));
      // WebKitGTK shows nothing at all for a picture, so the clipboard is read natively.
      else if (!e.clipboardData.types.length) void api.clipboardImage().then((url) => url && openImage(measured(url, "Pasted image")), () => {});
    };
    const over = (e: DragEvent) => e.dataTransfer?.types.includes("Files") && e.preventDefault();
    const drop = (e: DragEvent) => {
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      e.preventDefault();
      openImage(read(file));
    };
    window.addEventListener("paste", paste);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => (window.removeEventListener("paste", paste), window.removeEventListener("dragover", over), window.removeEventListener("drop", drop));
  });
  const sketch = sketches.find((k) => k.id === chosen);
  /** The 3D view, for the menu items that turn the camera. */
  const viewport = useRef<Viewport>(undefined);
  /** A feature that a menu asked to open. */
  const [toOpen, setToOpen] = useState<{ part: string; index: number }>();
  const [materials, setMaterials] = useState<[string, number][]>([]);
  useEffect(() => void api.materials().then(setMaterials), []);
  const listed = useMemo(() => outlineOf(document), [document]);
  const grouped = useMemo(() => chosenParts(listed, group), [listed, group]);
  const shown = useMemo(() => shownOf(document, open.parts, hidden, group.length ? grouped : picked), [document, open.parts, hidden, picked, group, grouped]);
  const part = document.parts.find((p) => p.id === picked);
  const visible = useMemo(() => (document.sketches ?? []).filter((k) => !hidden.has(k.id) || k.id === chosen), [document.sketches, hidden, chosen]);
  const dimensioned = useMemo(() => visible.filter((k) => !hidden.has(k.id)).map((k) => ({ sketch: k, space: sketchSpace(k, open.parts) })), [visible, hidden, open.parts]);
  useEffect(() => setShow({ model: true, final: false }), [drawing?.id]);
  /** The model around the sketch being drawn: as it was before it, unless Final. */
  const around = useMemo(() => {
    if (!drawing) return undefined;
    const [doc, views] = show.final || !original ? [document, open.parts] : original;
    return { under: underOf(drawing, doc, views, hidden), shown: show.model ? shownOf(doc, views, hidden) : [] };
  }, [drawing, show, original, document, open.parts, hidden]);
  /** The picked plane or mate connector. */
  const [marked, setMarked] = useState<string>();
  const regions = useMemo(() => visible.flatMap(regionsOf), [visible]);
  useEffect(() => void ((setup || modify || shape || body || placing || drawing || chosen || picked) && (setPictured(undefined), setMarks(undefined), setAdding(undefined))));

  /** A point picked in the view, in the space of its part. */
  const local = (s: Source) => {
    const shift = open.parts.find((v) => v.id === s.of)?.at ?? [0, 0, 0];
    return s.at!.map((v, i) => v - shift[i]) as [number, number, number];
  };
  /** The flat face of a part that a pick is on. */
  const faceOf = (s: Source) => {
    const mesh = open.parts.find((v) => v.id === s.of)?.mesh;
    if (!mesh || !s.at) return undefined;
    const at = local(s);
    const distance = (f: (typeof mesh.faces)[number]) => Math.abs(f.normal.reduce((sum, n, i) => sum + n * at[i], 0) - f.offset);
    const face = mesh.faces.filter((f) => f.flat && distance(f) < 1e-3)[0];
    return face && { normal: face.normal, offset: face.offset, at };
  };
  const profiled = picks.length ? setup : undefined;
  const extrude = profiled?.kind === "extrude" ? profiled : undefined;
  const into = !!extrude && (extrude.op === "remove" || extrude.op === "intersect");
  const onFace = picks.some((p) => p.kind === "face" || !!sketches.find((k) => k.id === p.sketch)?.on);
  const reverse = setup?.reverse ?? (into && onFace);
  const made = setup && madeOf(setup, picks, reverse);
  const hits = preview?.hits ?? [];
  const scope = setup?.all ? hits : (setup?.scope?.filter((id) => hits.includes(id)) ?? (hits.length === 1 ? hits : []));
  const command: Command | undefined = made && setup && (setup.edit
    ? { do: "setFeature", ...setup.edit, feature: made }
    : {
        do: "make",
        feature: made,
        scope: !("op" in made) || made.op === "new" ? [] : made.kind === "rib" ? made.parts.slice(0, 1) : scope,
        name: `Part ${document.parts.length + 1}`,
        material: document.materials?.[0] ?? setting("parts.material"),
        color: COLORS[document.parts.length % COLORS.length],
      });
  const added = modify && featureOf(modify);
  const fab = body && FABRICATION.includes(body.tool) && complete(body) ? fabrication(body, (s) => local(s), (s) => faceOf(s)) : undefined;
  const built: Command | undefined = !body || !complete(body) ? undefined
    : !FABRICATION.includes(body.tool) ? { do: body.id ? "setBody" : "addBody", body }
    : !fab ? undefined
    : fab.part ? { do: "addFeature", part: fab.part, feature: fab.feature }
    : { do: "addPart", name: `Part ${document.parts.length + 1}`, material: document.materials?.[0] ?? setting("parts.material"), color: COLORS[document.parts.length % COLORS.length], feature: fab.feature };
  const shaped = shape && commandOf(shape, open.parts, document.references ?? []);
  const wanted: Command | undefined = command ?? built ?? shaped ?? (added && modify?.part ? { do: "addFeature", part: modify.part, feature: added } : undefined);
  const asked = wanted ? JSON.stringify(wanted) : "";
  const references = (preview?.of === asked && !preview.error && shape ? preview.document : document).references;
  const lines = useMemo(
    () => [
      ...visible.filter((k) => k.id !== drawing?.id).map((k) => ({ points: wires(k, sketchSpace(k, open.parts)), on: k.id === chosen })),
      ...(references ?? []).filter((r) => !hidden.has(r.id)).map((r) => ({ points: outline(r), on: r.id === marked || !document.references?.some((d) => d.id === r.id) })),
    ],
    [visible, drawing, chosen, open.parts, references, hidden, marked, document.references],
  );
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
  const view0 = (id: string) => open.parts.find((v) => v.id === id);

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
  useEffect(() => (setShapes(undefined), setDrawing(undefined), setPlacing(false), setPicks([]), setSetup(undefined), setModify(undefined), setShape(undefined), setEdges([]), setBody(undefined), setAdding(undefined), setMarks(undefined), setDraft(undefined)), [hash]);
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

  const stop = () => (setPictured(undefined), setAdding(undefined), setMarks(undefined), setSetup(undefined), setModify(undefined), setShape(undefined), setBody(undefined), setPicks([]), setEdges([]));
  const shapeReady = !!shaped && preview?.of === asked && !preview.error;
  const acceptShape = async () => {
    if (!shapeReady || !(await act(wanted!))) return;
    stop();
  };
  const startShape = (tool: ShapeTool) => {
    const next = shaping(tool, picked, document);
    stop();
    setPlacing(false);
    setChosen(undefined);
    setShape(next);
  };
  const construct = (tool: string) => {
    stop();
    setPlacing(false);
    setChosen(undefined);
    setPicked(undefined);
    setField(0);
    setBody(blankBody(tool));
  };
  const editBody = (b: Body) => (construct(b.tool), setBody(structuredClone(b)));
  const bodyReady = !!built && preview?.of === asked && !preview.error;
  const acceptBody = async () => {
    if (bodyReady && (await act(built!))) stop();
  };
  /** Adds what was clicked to the field. `whole` is for a click in a list. */
  const feed = (of: string, at?: Source["at"], what?: "face" | "edge") => {
    const spec = body && BODY_TOOLS[body.tool].picks?.[field];
    if (!body || !spec || of === body.id) return;
    // A bend or a plate needs the very edge or face of a part.
    if (FABRICATION.includes(body.tool) && spec.take !== "whole" && (!at || what !== spec.take || !document.parts.some((p) => p.id === of))) return;
    if (FABRICATION.includes(body.tool) && spec.take === "whole" && !sketches.some((k) => k.id === of)) return;
    const whole = spec.take === "whole" || !at || (spec.take === "face" && what !== "face") || (spec.take === "edge" && what !== "edge");
    const next = withPick(body, field, whole ? { of } : { of, at, face: spec.take === "face" });
    setBody(next);
    if (!spec.many && next.picks[field].length && field + 1 < next.picks.length && !next.picks[field + 1].length) setField(field + 1);
  };
  /** A point of a part's mesh, in the space of the view. */
  const placed = (of: string, at: [number, number, number]) => {
    const shift = open.parts.find((v) => v.id === of)?.at ?? [0, 0, 0];
    return at.map((v, i) => v + shift[i]) as [number, number, number];
  };
  const sourceName = (s: Source) => {
    const what = sketches.find((k) => k.id === s.of) ?? document.parts.find((p) => p.id === s.of) ?? document.bodies?.find((b) => b.id === s.of);
    return `${s.at ? (s.face ? "Face of " : "Edge of ") : ""}${what?.name ?? "something gone"}`;
  };
  const modifiable = !!added && preview?.of === asked && !preview.error;
  const acceptModify = async () => {
    if (!modifiable || !(await act(wanted!))) return;
    setPicked(modify!.part);
    stop();
  };
  /** Takes what is already picked, or the selected part. A menu gives its own picks. */
  const startModify = (tool: Tool, given?: { edges?: EdgeAt[]; faces?: FaceRef[] }) => {
    const faces = given ? (given.faces ?? []) : picks.flatMap((p) => (p.kind === "face" ? [p.ref] : []));
    const held = given ? (given.edges ?? []) : edges;
    const of = held[0]?.part ?? faces[0]?.part ?? modify?.part ?? picked ?? (document.parts.length === 1 ? document.parts[0].id : undefined);
    const spec = TOOLS[tool];
    const first = spec.slots[0];
    const taken: Picked[] = first && first.round !== "only" ? faces.filter((f) => f.part === of).map(({ normal, offset, at, face }) => ({ normal, offset, at, face })) : [];
    setPlacing(false);
    setBody(undefined);
    setSetup(undefined);
    setShape(undefined);
    setBody(undefined);
    setChosen(undefined);
    setModify({
      tool,
      part: of,
      options: spec.start(),
      slots: [first?.one ? taken.slice(0, 1) : taken, []],
      field: first?.one && taken.length ? 1 : 0,
      points: held.filter((e) => e.part === of).map((e) => e.at),
      group: "picked",
      ids: [],
    });
    setPicks([]);
    setEdges([]);
  };
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-2);
  const samePick = (a: Picked, b: Picked) =>
    a.face !== undefined && b.face !== undefined ? a.face === b.face : Math.abs(a.offset - b.offset) < 1e-6 && a.normal.every((v, i) => Math.abs(v - b.normal[i]) < 1e-6) && near(a.at, b.at);
  /** The points of a sketch that a hole can go at. */
  const spots = (k: Drawing) => {
    const ids = new Set(k.entities.flatMap((e) => (e.t === "point" || e.t === "circle" ? [e.c] : [])));
    return k.points.filter((p) => ids.has(p.id));
  };
  /** All the points of a sketch, for holes. */
  const drillAll = (m: Modify, k: Drawing) => {
    const of = m.part ?? k.on?.part;
    if (!spots(k).length) return onError(`${k.name} has no points or circles.`);
    setModify({ ...m, part: of, sketch: k.id, ids: spots(k).map((p) => p.id) });
  };
  /** A click in the view while a tool is being set up. */
  const give = (m: Modify, hit: Hit | undefined) => {
    if (hit?.kind === "point") {
      const [sketch, id] = [hit.key.split(":")[0], Number(hit.key.split(":")[1])];
      const ids = m.sketch === sketch ? m.ids : [];
      return setModify({ ...m, sketch, ids: ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id] });
    }
    if (!hit || (hit.kind !== "edge" && hit.kind !== "face")) return;
    const of = hit.kind === "edge" ? hit.part : hit.ref.part;
    // For holes the click only says which part gets them.
    if (m.tool === "hole") return setModify({ ...m, part: of });
    // Picks of another part start over on that one.
    const base: Modify = m.part === of ? m : { ...m, part: of, points: [], slots: [[], []], field: 0 };
    if (hit.kind === "edge") {
      const rest = base.points.filter((p) => !near(p, hit.at));
      setModify({ ...base, group: "picked", points: rest.length < base.points.length ? rest : [...rest, hit.at] });
      return;
    }
    const spec = TOOLS[m.tool];
    const slot = spec.slots[base.field];
    const { normal, offset, at, face } = hit.ref;
    const flat = view0(of)?.mesh?.faces[face ?? -1]?.flat ?? true;
    if (slot.round === "no" && !flat) return onError(`${slot.name}: pick a flat face.`);
    if (slot.round === "only" && flat) return onError(`${slot.name}: pick a round face.`);
    const pick: Picked = { normal: flat ? normal : [0, 0, 0], offset: flat ? offset : 0, at, face };
    const held = base.slots[base.field];
    const rest = held.filter((f) => !samePick(f, pick));
    const added = rest.length === held.length;
    const next = added ? (slot.one ? [pick] : [...rest, pick]) : rest;
    const slots = base.slots.map((s, k) => (k === base.field ? next : s)) as Modify["slots"];
    // On to the next slot when this one is full, or after the first pick of a blend.
    const on = added && base.field === 0 && spec.slots.length > 1 && (slot.one || m.tool === "blend");
    setModify({ ...base, group: "picked", slots, field: on ? 1 : base.field });
  };
  const unscoped = command?.do === "make" && "op" in command.feature && command.feature.op !== "new" && !command.scope.length;
  const ready = !!command && preview?.of === asked && !preview.error && !unscoped;
  const accept = async () => {
    if (!ready || !(await act(command!))) return;
    // What it was made from is out of the way afterwards.
    const used = [...picks.flatMap((p) => (p.kind === "face" ? [] : [p.sketch])), ...(setup?.path ? [setup.path] : []), ...(setup?.kind === "thicken" ? setup.parts : [])];
    if (!setup?.edit) setHidden((all) => new Set([...all, ...used]));
    setChosen(undefined);
    stop();
  };
  const startMake = (kind: Kind, given?: Pick[]) => {
    setPlacing(false);
    setBody(undefined);
    setModify(undefined);
    setShape(undefined);
    setEdges([]);
    // A picked sketch stands for all of its regions, or for the lines of a rib.
    const taken = given ?? (!picks.length && chosen && kind !== "rib" && kind !== "thicken" && kind !== "enclose" ? [{ kind: "sketch" as const, sketch: chosen }] : picks);
    setPicks(taken);
    setSetup((s) => (s?.kind === kind && !given ? s : {
      ...blankSetup(kind),
      path: kind === "rib" ? (chosen ?? "") : "",
      parts: kind === "rib" && document.parts.length === 1 ? [document.parts[0].id] : [],
    }));
  };
  const change = (next: Partial<Setup>) => setSetup((s) => s && { ...s, ...next });
  /** Opens a feature in the dialog that made it. */
  const editMade = (of: Part, index: number) => {
    const found = setupOf(of.features[index], document, { part: of.id, index });
    if (!found) return false;
    setPlacing(false);
    setBody(undefined);
    setShape(undefined);
    setModify(undefined);
    setEdges([]);
    setChosen(undefined);
    setPicks(found.picks);
    setSetup(found.setup);
    return true;
  };
  const startSketch = () => (stop(), setPlacing(true), setChosen(undefined), setPicked(undefined));
  const edit = (k: Drawing) => (stop(), setPlacing(false), setDrawing(k));
  const draw = (on: Drawing) => (setPlacing(false), setDrawing(on));

    useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && !!e.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable]");
      if (busy || typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.shiftKey && e.key.toLowerCase() === "e") startMake("extrude");
      else if (e.shiftKey && e.key.toLowerCase() === "w") startMake("revolve");
      else if (e.shiftKey && e.key.toLowerCase() === "s") startSketch();
      else if (e.shiftKey && e.key.toLowerCase() === "f") startModify("fillet");
      else if (e.key.toLowerCase() === "m" && !e.shiftKey && !setup && !modify && !body && !placing) startShape("transform");
      else if (e.key === "Enter" && modify && !(e.target instanceof HTMLButtonElement)) void acceptModify();
      else if (e.key === "Escape") (stop(), setPlacing(false));
      else if (e.key === "Enter" && shape && !(e.target instanceof HTMLButtonElement)) void acceptShape();
      else if (e.key === "Enter" && body && !(e.target instanceof HTMLButtonElement)) void acceptBody();
      else if (e.key === "Enter" && setup && !(e.target instanceof HTMLButtonElement)) void accept();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const regionOf = (pick: Pick) => regions.find((r) => pick.kind === "region" && r.sketch === pick.sketch && holds(r, pick.at));
  const name = (pick: Pick) => {
    if (pick.kind === "face") return `Face of ${[...document.parts, ...(document.bodies ?? [])].find((p) => p.id === pick.ref.part)?.name}`;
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

  /** A click that fills a slot of the dialog other than its profiles. */
  const give2 = (s: Setup, hit: Hit): boolean => {
    if (s.slot === "target") {
      const end = s.kind === "extrude" ? s.end : s.turn;
      if (end === "face" && hit.kind === "face") change({ face: hit.ref });
      else if (end === "part" && (hit.kind === "face" || hit.kind === "part" || hit.kind === "edge")) change({ target: hit.kind === "face" ? hit.ref.part : hit.part });
      else if (end === "vertex" && hit.kind === "edge") change({ vertex: { part: hit.part, at: hit.at } });
      return true;
    }
    if (s.slot === "control" && s.control === "faces") {
      if (hit.kind === "face") change({ controlFace: hit.ref });
      return true;
    }
    if (s.slot === "profile") return false;
    if (hit.kind !== "edge") return true;
    const id = s.slot === "control" ? "lock" : s.slot;
    const picked = { part: hit.part, at: hit.at };
    const old = s.edges[id] ?? [];
    const rest = old.filter((e) => e.part !== hit.part || !near(e.at, hit.at));
    change({ edges: { ...s.edges, [id]: id === "path" ? (rest.length < old.length ? rest : [...old.filter((e) => e.part === hit.part), picked]) : [picked] } });
    return true;
  };
  const onHit = (hit: Hit | undefined) => {
    if (adding?.url) {
      if (hit?.kind === "plane") lay(blank(hit.plane));
      else if (hit?.kind === "face") lay({ ...blank("top"), on: { part: hit.ref.part, normal: hit.ref.normal, ...faceSpace(hit.ref.normal, hit.ref.offset) } });
      return;
    }
    if (placing) {
      if (hit?.kind === "plane") draw(blank(hit.plane));
      else if (hit?.kind === "face") {
        const { part: of, normal, offset } = hit.ref;
        draw({ ...blank("top"), on: { part: of, normal, ...faceSpace(normal, offset) } });
      }
      return;
    }
    if (body) {
      if (hit?.kind === "region") feed(regions.find((r) => r.key === hit.key)!.sketch);
      else if (hit?.kind === "edge") feed(hit.part, placed(hit.part, hit.at), "edge");
      else if (hit?.kind === "face") feed(hit.ref.part, placed(hit.ref.part, hit.ref.at), "face");
      else if (hit?.kind === "part") feed(hit.part, hit.at && placed(hit.part, hit.at), "face");
      return;
    }
    if (modify) return give(modify, hit);
    if (setup && hit && give2(setup, hit)) return;
    if (shape) {
      if (hit?.kind === "plane") return setShape(shapePick(shape, undefined, { kind: hit.plane }, undefined));
      if (hit?.kind === "face") {
        const { part: of, normal, offset } = hit.ref;
        return setShape(shapePick(shape, of, { kind: "face", normal, offset }, undefined));
      }
      if (hit?.kind === "edge" && shape.field === "points") {
        const mesh = open.parts.find((v) => v.id === hit.part)?.mesh;
        if (!mesh) return;
        const at = snapAt(mesh, hit.at);
        // For a free move the point is where the arrows go.
        if (shape.tool === "transform") return setShape({ ...shape, field: "parts", pivot: placed(hit.part, at) });
        return setShape(shapePick(shape, hit.part, undefined, undefined, at));
      }
      if (hit?.kind === "edge") {
        const mesh = open.parts.find((v) => v.id === hit.part)?.mesh;
        return setShape(shapePick(shape, hit.part, undefined, mesh ? axisAt(mesh, hit.at) : undefined));
      }
      if (hit?.kind === "part") setShape(shapePick(shape, hit.part, undefined, undefined));
      return;
    }
    if (hit?.kind === "edge" && document.bodies?.some((b) => b.id === hit.part)) {
      pickPart(hit.part);
      return;
    }
    if (hit?.kind === "edge") {
      if (setup) return;
      setEdges((all) => {
        const rest = all.filter((e) => e.part === hit.part && !near(e.at, hit.at));
        return all.some((e) => e.part === hit.part && near(e.at, hit.at)) ? rest : [...rest, { part: hit.part, at: hit.at }];
      });
      setChosen(undefined);
      setPicked(hit.part);
      return;
    }
    if (!hit) setEdges([]);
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

  const flip = (id: string) =>
    setHidden((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const pickPart = (id: string | undefined) => (setPicked(id), setChosen(undefined));
  /** Hides or shows all of `ids` but `keep`. */
  const only = (ids: string[], keep?: string) =>
    setHidden((all) => new Set([...[...all].filter((id) => !ids.includes(id)), ...(keep ? ids.filter((id) => id !== keep) : [])]));
  const rename = (title: string, old: string, run: (name: string) => Command) =>
    void askText(title, old).then((name) => name !== undefined && name !== old && void act(run(name)));

  const sketchItems = (k: Drawing): Item[] => [
    { heading: k.name },
    { label: "Edit sketch", run: () => edit(k) },
    { label: "Extrude", key: "Shift+E", run: () => (stop(), setChosen(k.id), setPicked(undefined), startMake("extrude", [{ kind: "sketch", sketch: k.id }])) },
    { label: "Rename…", run: () => rename("Sketch name", k.name, (name) => ({ do: "setSketch", sketch: { ...k, name } })) },
    { label: "View normal to", run: () => viewport.current?.normalTo(sketchSpace(k, open.parts).n) },
    "-",
    { label: hidden.has(k.id) ? "Show" : "Hide", run: () => flip(k.id) },
    { label: "Hide other sketches", run: () => only(sketches.map((s) => s.id), k.id) },
    { label: "Show all sketches", run: () => only(sketches.map((s) => s.id)) },
    "-",
    { label: "Delete", danger: true, run: () => void act({ do: "removeSketch", sketch: k.id }) },
  ];

  const showParts = (ids: string[], on: boolean) => setHidden((all) => new Set(on ? [...all].filter((id) => !ids.includes(id)) : [...all, ...ids]));
  const arrange = (next: Node[]) => act({ do: "arrange", outline: next });
  const pickLines = (ids: string[]) => {
    setChosen(undefined);
    setPlacing(false);
    if (ids.length === 1 && document.parts.some((p) => p.id === ids[0])) return setPicked(ids[0]);
    setOne(undefined);
    setGroup(ids);
  };
  const newFolder = (ids: string[]) =>
    void askText("Folder name", freeName(listed)).then(async (name) => {
      if (!name?.trim()) return;
      const id = freeId(listed);
      if ((await arrange(filed(listed, ids, name))) && ids.length) pickLines([id]);
    });
  /** For folders and several parts: what makes sense for all of them at once. */
  const groupMenu = (ids: string[]): Item[] => {
    const held = chosenParts(listed, ids);
    const parts = document.parts.filter((p) => held.includes(p.id));
    const one = ids.length === 1 ? find(listed, ids[0]) : undefined;
    const folder = one && typeof one.node !== "string" ? one.node : undefined;
    const title = folder?.name ?? `${held.length} parts`;
    const none = !held.length;
    const off = !none && held.every((id) => hidden.has(id));
    const saved = (what: Promise<string>) => void what.then((path) => onNote(`Saved to ${path}`), (e) => onError(String(e)));
    const stl = async () => {
      try {
        let last = "";
        for (const p of parts) last = await api.export(open.id, p.id, "stl");
        onNote(`Saved ${parts.length} STL files, the last to ${last}`);
      } catch (e) {
        onError(String(e));
      }
    };
    return [
      { heading: title },
      ...(folder ? [{ label: "Rename…", run: () => rename("Folder name", folder.name, (name) => ({ do: "arrange", outline: renamed(listed, folder.id, name) })) }] : []),
      { label: "Material", disabled: none, sub: materials.map(([m]) => ({ label: m, checked: parts.every((p) => p.material === m), run: () => void act({ do: "setParts", parts: held, material: m }) })) },
      { label: "Color", disabled: none, sub: PALETTE.map(([color, name]) => ({ label: name, checked: parts.every((p) => p.color === color), run: () => void act({ do: "setParts", parts: held, color }) })) },
      { label: "Export", disabled: none, sub: [{ label: "STL, one file per part", run: () => void stl() }, { label: "STEP, one file", run: () => saved(api.export(open.id, folder ? folder.id : held.join(","), "step")) }] },
      { label: "Zoom to", disabled: none || off, run: () => viewport.current?.zoomTo(held) },
      "-",
      { label: off ? "Show" : "Hide", disabled: none, run: () => showParts(held, off) },
      { label: "Hide other parts", disabled: none, run: () => setHidden((all) => new Set([...[...all].filter((id) => !held.includes(id)), ...document.parts.map((p) => p.id).filter((id) => !held.includes(id))])) },
      { label: "Show all parts", run: () => showParts(document.parts.map((p) => p.id), true) },
      "-",
      { label: "Add selection to folder…", run: () => newFolder(ids) },
      ...(folder ? [{ label: "Unpack folder", run: () => void arrange(unpacked(listed, folder.id)) }] : []),
      ...(one?.parent ? [{ label: "Move out of folder", run: () => void arrange(movedOut(listed, ids[0])) }] : []),
      "-",
      {
        label: `Delete ${held.length} ${held.length === 1 ? "part" : "parts"}`,
        danger: true,
        disabled: none,
        run: () => void askYes(`Delete ${held.length} ${held.length === 1 ? "part" : "parts"}?`, "Delete").then((yes) => yes && act({ do: "removeParts", parts: held })),
      },
    ];
  };

  const ownItems = (of: Part): Item[] => {
    const ids = document.parts.map((p) => p.id);
    const failed = !!open.parts.find((v) => v.id === of.id)?.failure;
    const save = (format: "step" | "stl" | "flatStep" | "flatStl") => () => void api.export(open.id, of.id, format).then((path) => onNote(`Saved to ${path}`), (e) => onError(String(e)));
    return [
      { label: "Move…", key: "M", run: () => moveParts([of.id]) },
      { label: "Rename…", run: () => rename("Part name", of.name, (name) => ({ do: "renamePart", part: of.id, name })) },
      { label: "Material", sub: materials.map(([m]) => ({ label: m, checked: m === of.material, run: () => void act({ do: "setMaterial", part: of.id, material: m }) })) },
      { label: "Color", sub: PALETTE.map(([color, name]) => ({ label: name, checked: color === of.color, run: () => void act({ do: "setColor", part: of.id, color }) })) },
      { label: "Export", disabled: failed, sub: [{ label: "STL", run: save("stl") }, { label: "STEP", run: save("step") }, ...(of.features[0]?.kind === "sheetMetal" ? [{ label: "Flat pattern STL", run: save("flatStl") }, { label: "Flat pattern STEP", run: save("flatStep") }] : [])] },
      { label: "Zoom to", disabled: hidden.has(of.id), run: () => viewport.current?.zoomTo(of.id) },
      "-",
      { label: hidden.has(of.id) ? "Show" : "Hide", run: () => flip(of.id) },
      { label: "Hide other parts", run: () => only(ids, of.id) },
      { label: "Show all parts", run: () => only(ids) },
      "-",
      { label: "Add selection to folder…", run: () => newFolder([of.id]) },
      ...(find(listed, of.id)?.parent ? [{ label: "Move out of folder", run: () => void arrange(movedOut(listed, of.id)) }] : []),
    ];
  };
  /** The scripts are read first, so that the menu does not grow once it is up. */
  const partMenu = (of: Part, at: { x: number; y: number }, above: Item[] = []) => {
    pickPart(of.id);
    void partItems(open.id, of.id, run)
      .catch((e) => (onError(String(e)), []))
      .then((scripted) => {
        const rest: Item[] = [...ownItems(of), ...(scripted.length ? (["-", ...scripted] as Item[]) : []), "-", { label: "Delete part", danger: true, run: () => void act({ do: "removePart", part: of.id }) }];
        openMenu(at, above.length ? [...above, "-", { label: of.name, sub: rest }] : [{ heading: of.name }, ...rest]);
      });
  };

  const featureItems = (of: Part, i: number): Item[] => {
    const f = of.features[i];
    const off = !!of.suppressed?.includes(i);
    const name = of.names?.[i] ?? title(f);
    const drawn = sketches.filter((k) => sketchesOf(f).includes(k.id));
    return [
      { heading: `${name} of ${of.name}` },
      { label: "Edit…", run: () => void (editMade(of, i) || setToOpen({ part: of.id, index: i })) },
      ...drawn.map((k): Item => ({ label: `Edit ${k.name}`, run: () => setDrawing(k) })),
      { label: "Rename…", run: () => rename("Feature name", name, (next) => ({ do: "renameFeature", part: of.id, index: i, name: next })) },
      { label: off ? "Unsuppress" : "Suppress", disabled: i === 0, run: () => void act({ do: "suppress", part: of.id, index: i, on: !off }) },
      { label: "Roll back to here", run: () => void act({ do: "rollTo", part: of.id, index: i }) },
      "-",
      { label: "Delete", danger: true, disabled: i === 0, run: () => void act({ do: "removeFeature", part: of.id, index: i }) },
    ];
  };

  const variableItems = (name: string, value: string): Item[] => [
    { heading: name },
    { label: "Rename…", run: () => rename("Variable name", name, (to) => ({ do: "renameVariable", name, to })) },
    { label: "Copy name", run: () => void api.copyText(name) },
    { label: "Copy value", run: () => void api.copyText(value) },
    "-",
    { label: "Delete", danger: true, run: () => void act({ do: "removeVariable", name }) },
  ];

  const onMenu = (hit: Hit | undefined, at: { x: number; y: number }, view: Viewport) => {
    if (setup || modify || shape || body) return;
    const onPlane = (plane: Drawing["plane"]): Item[] => [
      { label: "New sketch on plane", run: () => draw(blank(plane)) },
      { label: "View normal to", run: () => view.normalTo([...PLANES[plane]]) },
    ];
    if (hit?.kind === "plane") return openMenu(at, [{ heading: `${hit.plane[0].toUpperCase() + hit.plane.slice(1)} plane` }, ...onPlane(hit.plane)]);
    if (placing) return;
    if (hit?.kind === "region") {
      const found = regions.find((r) => r.key === hit.key)!;
      const k = sketches.find((s) => s.id === found.sketch)!;
      setChosen(k.id);
      setPicked(undefined);
      const extrudeIt = () => startMake("extrude", [{ kind: "region", sketch: k.id, at: found.hint }]);
      return openMenu(at, [{ heading: `Region of ${k.name}` }, { label: "Extrude region", run: extrudeIt }, "-", { label: k.name, sub: sketchItems(k).slice(1) }]);
    }
    if (hit?.kind === "face") {
      const { part: id, normal, offset } = hit.ref;
      const of = document.parts.find((p) => p.id === id);
      if (!of) return;
      return partMenu(of, at, [
        { heading: `Face of ${of.name}` },
        { label: "New sketch on face", run: () => draw({ ...blank("top"), on: { part: id, normal, ...faceSpace(normal, offset) } }) },
        { label: "Extrude face", run: () => startMake("extrude", [{ kind: "face", ref: hit.ref }]) },
        { label: "View normal to", run: () => view.normalTo(normal) },
        "-",
        ...(["fillet", "chamfer", "shell", "hole", "draft", "move", "del", "replace"] as const).map((tool): Item => ({ label: TOOLS[tool].name, run: () => startModify(tool, { faces: [hit.ref] }) })),
      ]);
    }
    if (hit?.kind === "edge") {
      const of = document.parts.find((p) => p.id === hit.part);
      if (!of) return;
      return partMenu(of, at, [
        { heading: `Edge of ${of.name}` },
        ...(["fillet", "chamfer"] as const).map((tool): Item => ({ label: TOOLS[tool].name, run: () => startModify(tool, { edges: [{ part: hit.part, at: hit.at }] }) })),
      ]);
    }
    if (hit?.kind === "part") {
      const of = document.parts.find((p) => p.id === hit.part);
      return of && partMenu(of, at);
    }
    openMenu(at, [
      { label: "New sketch", key: "Shift+S", run: startSketch },
      { label: "Extrude", key: "Shift+E", run: () => startMake("extrude") },
      "-",
      { label: "Zoom to fit", key: "F", run: () => view.fit() },
      { label: "View", sub: SIDES.map(([side, label], i) => ({ label, key: i ? undefined : "Shift+7", run: () => view.look(side) })) },
      { label: "Show all", disabled: !hidden.size, run: () => setHidden(new Set()) },
    ]);
  };

  /** Opens the arrows on the given parts, such as those of a composite. */
  const moveParts = (ids: string[]) => {
    const next = shaping("transform", ids[0], document);
    stop();
    setPlacing(false);
    setChosen(undefined);
    setShape({ ...next, parts: ids });
  };

  const picking: Picking = {
    planes: !!adding?.url || placing || shape?.field === "plane" || shape?.field === "plane2",
    regions: placing || shape
      ? []
      : regions.map((r) => {
          const space = sketchSpace(sketches.find((k) => k.id === r.sketch)!, open.parts);
          const on = picks.some((p) => (p.kind === "sketch" && p.sketch === r.sketch) || regionOf(p) === r);
          return { key: r.key, on, loops: [r.outer, ...r.holes].map((l) => l.map((p) => inSpace(space, p))) };
        }),
    faces: modify?.part ? modify.slots.flat().map((face) => ({ ...face, part: modify.part! })) : picks.flatMap((p) => (p.kind === "face" ? [p.ref] : [])),
    edges: !placing && (setup ? setup.slot !== "profile" : !modify || modify.tool === "fillet" || modify.tool === "chamfer") && (!shape || shape.field === "axis" || shape.field === "axis2" || shape.field === "points"),
    rounds: !!modify && modify.tool !== "hole",
    points:
      modify?.tool === "hole"
        ? sketches.flatMap((k) => {
            const space = sketchSpace(k, open.parts);
            return spots(k).map((p) => ({ key: `${k.id}:${p.id}`, at: inSpace(space, [p.x, p.y]), on: modify.sketch === k.id && modify.ids.includes(p.id) }));
          })
        : [],
    picked: modify?.part ? modify.points.map((at) => ({ part: modify.part!, at })) : setup ? Object.values(setup.edges).flatMap((e) => e ?? []) : edges,
    base: setup || modify || shape || body ? shownOf(document, open.parts, hidden) : undefined,
    onHit,
    onDouble: (hit) => {
      const found = hit.kind === "region" && sketches.find((k) => k.id === regions.find((r) => r.key === hit.key)?.sketch);
      if (found && !setup) edit(found);
    },
    label: (hit) => {
      if (hit.kind === "point") return `Point of ${sketches.find((k) => k.id === hit.key.split(":")[0])?.name}`;
      if (hit.kind === "plane") return `${hit.plane[0].toUpperCase() + hit.plane.slice(1)} plane`;
      if (hit.kind === "region") return `Region of ${sketches.find((k) => k.id === regions.find((r) => r.key === hit.key)?.sketch)?.name}`;
      if (hit.kind === "edge") return `Edge of ${document.parts.find((p) => p.id === hit.part)?.name}`;
      const of = document.parts.find((p) => p.id === (hit.kind === "face" ? hit.ref.part : hit.part))?.name;
      return hit.kind === "face" ? `Face of ${of}` : `${of}`;
    },
  };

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

  const eye = (id: string, name: string) => (
    <button title={hidden.has(id) ? "Show" : "Hide"} aria-label={`${hidden.has(id) ? "Show" : "Hide"} ${name}`} onClick={() => flip(id)}>
      {hidden.has(id) ? icons.eyeOff : icons.eye}
    </button>
  );

  const arrow = extrude && extrude.end === "blind" && !extrude.edit;
  const first = arrow ? anchor(picks[0], sketches, open.parts) : undefined;
  const distance = extrude ? Number(extrude.depth) || 0 : 0;
  const previewed = (made || added || built || shaped) && preview && !preview.error ? shownOf(preview.document, preview.parts, hidden) : undefined;
  let why = "";
  if (setup) why = missing(setup, picks);
  if (command && preview?.of === asked) {
    const op = (command.do === "make" && "op" in command.feature ? command.feature.op : "new") as Op;
    if (op !== "new" && setup?.kind !== "rib" && !hits.length) why = `Nothing to ${{ add: "add to", remove: "remove from", intersect: "intersect with", new: "" }[op]}. Flip the direction or change the size.`;
    else if (unscoped) why = "Pick the parts in the merge scope.";
    else why = preview.error ?? "";
  }

  const slots = toolSlot && panelSlot && boardSlot && viewport.current ? { tools: toolSlot, panel: panelSlot, board: boardSlot } : undefined;

  return (
    <div className={drawing ? "sketcher drawing" : "sketcher"}>
      {drawing ? <div className="slot" ref={setToolSlot} /> : <DesignTools onImage={addImageStart} imaging={!!adding || !!picture} onShape={startShape} shape={shape?.tool} onConstruct={construct} constructing={body?.tool} onSketch={startSketch} onMake={startMake} onModify={startModify} placing={placing} making={setup?.kind} modifying={modify?.tool} />}
      {drawing && slots && (
        <Sketcher
          key={drawing.id}
          start={drawing}
          under={around?.under}
          viewport={viewport.current!}
          space={sketchSpace(drawing, open.parts)}
          show={show}
          onShow={setShow}
          slots={slots}
          onCancel={() => setDrawing(undefined)}
          onDone={async (next) => {
            const done = await act(next.id ? { do: "setSketch", sketch: next } : { do: "addSketch", sketch: next });
            if (done) setDrawing(undefined);
            return done;
          }}
        />
      )}
      <div className="sketching">
      <Browser title="Browser">
        <h2>Sketches</h2>
        {sketches.map((k) => (
          <div key={k.id} className={k.id === chosen ? "item on" : "item"} onContextMenu={menuFor(() => (stop(), setChosen(k.id), setPicked(undefined), setPlacing(false), sketchItems(k)))}>
            <button
              className="grow"
              onClick={(e) => {
                if (body) return feed(k.id);
                if (modify?.tool === "hole") return drillAll(modify, k);
                if (e.detail === 2) return edit(k);
                // While a dialog is up, a sketch in the list goes into it.
                if (setup?.kind === "rib") return change({ path: k.id });
                if (setup && setup.slot === "path") return change({ path: k.id });
                if (setup && setup.kind !== "thicken" && setup.kind !== "enclose") return toggle({ kind: "sketch", sketch: k.id });
                stop();
                setChosen(k.id);
                setPicked(undefined);
                setPlacing(false);
              }}
            ><span className="cut">{k.name}</span></button>
            {eye(k.id, k.name)}
          </div>
        ))}
        {!many && <p className="dim">No sketches yet.</p>}
        <PictureList pictures={pictures} picked={pictured} unseen={unseen}
          url={urlOf}
          menu={imageItems}
          pick={(id) => (stop(), setPlacing(false), setChosen(undefined), setPicked(undefined), setPictured(id))}
          show={showImage} />
        {!!document.references?.length && <h2 className="next">Planes</h2>}
        {document.references?.map((r) => (
          <div key={r.id} className={r.id === marked ? "item on" : "item"}>
            <button className="grow" onClick={() => setMarked(r.id === marked ? undefined : r.id)}><span className="cut">{r.name}</span></button>
            {eye(r.id, r.name)}
            <button title="Delete" aria-label={`Delete ${r.name}`} onClick={() => void act({ do: "removeReference", reference: r.id })}>{icons.close}</button>
          </div>
        ))}
        {document.references?.filter((r) => r.id === marked).map((r) => <ReferenceForm key={r.id} reference={r} act={act} />)}
        <PartList
          document={document}
          views={open.parts}
          picked={picked ? [picked] : group}
          pick={pickLines}
          hidden={hidden}
          show={showParts}
          arrange={(next) => void arrange(next)}
          newFolder={() => newFolder(picked && document.parts.some((p) => p.id === picked) ? [picked] : group)}
          take={body ? (id) => feed(id) : undefined}
          partMenu={partMenu}
          groupMenu={groupMenu}
        />
        {!!document.composites?.length && <h2 className="next">Composite parts</h2>}
        {document.composites?.map((c) => {
          const off = c.parts.every((id) => hidden.has(id));
          const save = () => void api.export(open.id, c.id, "step").then((path) => onNote(`Saved to ${path}`), (e) => onError(String(e)));
          return (
            <div key={c.id}>
              <div className="item">
                <span className="grow cut">{c.name}</span>
                <button title="Move" aria-label={`Move ${c.name}`} onClick={() => moveParts(c.parts)}>Move</button>
                <button title="Export STEP" onClick={save}>STEP</button>
                <button title={off ? "Show" : "Hide"} aria-label={`${off ? "Show" : "Hide"} ${c.name}`} onClick={() => setHidden((all) => new Set(off ? [...all].filter((id) => !c.parts.includes(id)) : [...all, ...c.parts]))}>{off ? icons.eyeOff : icons.eye}</button>
                <button title="Delete" aria-label={`Delete ${c.name}`} onClick={() => void act({ do: "removeComposite", composite: c.id })}>{icons.close}</button>
              </div>
              <p className="dim">{c.parts.map((id) => document.parts.find((p) => p.id === id)?.name).join(", ")}</p>
            </div>
          );
        })}
        {!!document.bodies?.length && <h2 className="next">Curves and surfaces</h2>}
        {document.bodies?.map((b) => {
          const failed = open.parts.find((v) => v.id === b.id)?.failure;
          return (
            <div
              key={b.id}
              className={b.id === picked || b.id === body?.id ? "item on" : "item"}
              onContextMenu={menuFor(() => [
                { heading: b.name },
                { label: "Edit…", run: () => editBody(b) },
                { label: "Rename…", run: () => rename("Name", b.name, (name) => ({ do: "setBody", body: { ...b, name } })) },
                { label: hidden.has(b.id) ? "Show" : "Hide", run: () => flip(b.id) },
                "-",
                { label: "Delete", danger: true, run: () => void act({ do: "removeBody", body: b.id }) },
              ] as Item[])}
            >
              <button className="grow" title={failed?.why} onClick={(e) => (body ? feed(b.id) : e.detail === 2 ? editBody(b) : (pickPart(b.id), setPlacing(false)))}>
                <span className="cut">{b.name}</span>
                {failed && <span className="bad">Error</span>}
              </button>
              {eye(b.id, b.name)}
            </div>
          );
        })}
        <VariableList variables={document.variables} act={act} items={variableItems} />
      </Browser>
      <View3D
        onMenu={drawing ? undefined : onMenu}
        control={viewport}
        shown={around ? around.shown : previewed ?? (shape ? lit(shown, [...shape.parts, ...shape.tools, ...shape.targets]) : shown)}
        sketches={lines}
        images={images}
        dimensioned={drawing ? undefined : dimensioned}
        onPick={pickPart}
        picking={drawing ? undefined : picking}
        over={
          picture && !drawing && !unseen.has(picture.id)
            ? (viewport) => <PictureHandles viewport={viewport} picture={picture} views={open.parts} set={changeImage} marks={marks} onMark={marks ? (m) => setMarks((all) => (all && all.length < 2 ? [...all, m] : [m])) : undefined} />
            : drawing
            ? () => <div className="board-slot" ref={setBoardSlot} />
            : shape?.tool === "transform" && shape.way === "free" && shape.parts.length
            ? (viewport) => (
                <Triad
                  viewport={viewport}
                  at={pivotOf(shape, open.parts)}
                  snaps={snapsOf(shape, open.parts)}
                  value={shape.free}
                  onChange={(next) => setShape((s) => s && { ...s, free: { ...s.free, ...next } })}
                  onPivot={(pivot) => setShape((s) => s && { ...s, pivot })}
                  onAccept={() => void acceptShape()}
                  onCancel={stop}
                />
              )
            : first && extrude
            ? (viewport) => (
                <DepthArrow
                  key={picks[0].kind}
                  viewport={viewport}
                  at={first.at}
                  way={first.way}
                  depth={reverse ? -distance : distance}
                  fixed={false}
                  text={extrude.depth}
                  onDrag={(mm) => change({ depth: String(Math.abs(mm) || u.snap), reverse: mm < 0 })}
                  onType={(depth) => change({ depth })}
                  onAccept={() => void accept()}
                  onCancel={stop}
                />
              )
            : undefined
        }
        hint={drawing ? undefined : adding?.url ? "Click a plane or a flat face to lay the image on." : placing ? "Click a plane or a flat face to draw on." : count || many ? undefined : "Your sketches and parts show up here."}
      />
      <aside className="side right card">
        {drawing ? (
          <div className="slot" ref={setPanelSlot} />
        ) : adding ? (
          <>
            <h2>Reference image</h2>
            {adding.url ? (
              <>
                <img className="preview" src={adding.url} alt="" />
                <p className="dim">Pick a plane or a flat face: click it in the view, or pick a plane here.</p>
                {(["top", "front", "right"] as const).map((p) => <button key={p} onClick={() => lay(blank(p))}>{p[0].toUpperCase() + p.slice(1)} plane</button>)}
              </>
            ) : (
              <>
                <label className="drop-image">
                  <b>Choose an image…</b>
                  <span className="dim">PNG, JPEG, GIF, BMP or SVG. Or drop it on the window, or paste it with Ctrl+V.</span>
                  <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && openImage(read(e.target.files[0]))} />
                </label>
              </>
            )}
            <button onClick={() => setAdding(undefined)}>Cancel</button>
          </>
        ) : picture ? (
          <PicturePanel key={picture.id} picture={picture} set={changeImage} marks={marks}
            calibrate={(on) => (setMarks(on ? [] : undefined), on && viewport.current?.normalTo(picture.on ? picture.on.normal : [...PLANES[picture.plane]]))}
            onSketch={() => sketchOn(picture)}
            onRemove={() => removeImage(picture.id)} />
        ) : shape ? (
          <ShapePanel
            shaping={shape}
            set={(change) => setShape((s) => s && { ...s, ...change })}
            document={document}
            title={title}
            error={shaped && preview?.of === asked ? (preview.error ?? "") : ""}
            ready={shapeReady}
            onAccept={() => void acceptShape()}
            onCancel={stop}
          />
        ) : body ? (
          <Construct
            key={body.id || body.tool}
            body={body}
            field={field}
            setField={setField}
            set={setBody}
            name={sourceName}
            error={built && preview?.of === asked ? (preview.error ?? "") : ""}
            ready={bodyReady}
            onAccept={() => void acceptBody()}
            onCancel={stop}
          />
        ) : modify ? (
          <ModifyPanel
            modify={modify}
            partName={document.parts.find((p) => p.id === modify.part)?.name}
            sketchName={sketches.find((k) => k.id === modify.sketch)?.name}
            set={(change) => setModify((m) => m && { ...m, ...change })}
            error={added && preview?.of === asked ? (preview.error ?? "") : ""}
            ready={modifiable}
            onAccept={() => void acceptModify()}
            onCancel={stop}
          />
        ) : setup ? (
          <MakePanel
            setup={setup}
            set={change}
            rows={picks.map(name)}
            onDrop={(row) => setPicks((all) => all.filter((_, i) => i !== row))}
            parts={document.parts}
            surfaces={[...document.parts, ...(document.bodies ?? [])].filter((p) => open.parts.some((v) => v.id === p.id && v.surface && v.mesh?.triangles.length))}
            sketches={sketches}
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
            {(document.references ?? []).map((r) => <button key={r.id} onClick={() => draw({ ...blank("top"), on: r.frame, reference: r.id })}>{r.name}</button>)}
            <button onClick={() => setPlacing(false)}>Cancel</button>
          </>
        ) : group.length ? (
          <GroupPanel outline={listed} ids={group} parts={document.parts.filter((p) => grouped.includes(p.id))} />
        ) : sketch ? (
          <SketchPanel key={sketch.id} sketch={sketch} act={act} onEdit={() => edit(sketch)} onExtrude={() => startMake("extrude")} picked={picks.map(name)} />
        ) : part && view ? (
          <Inspector key={part.id} part={part} view={view} act={act} sketches={sketches} onMade={(i) => editMade(part, i)} menu={featureItems} wanted={toOpen?.part === part.id ? toOpen.index : undefined} onOpened={() => setToOpen(undefined)} onShapes={(index) => setShapes({ part, index })} onDraw={setDrawing} onError={onError} />
        ) : null}
      </aside>
      </div>
    </div>
  );
}

/** What is picked when it is a folder or several parts. */
function GroupPanel({ outline, ids, parts }: { outline: Node[]; ids: string[]; parts: Part[] }) {
  const one = ids.length === 1 ? find(outline, ids[0])?.node : undefined;
  const folder = typeof one === "object" ? one : undefined;
  const material = parts.every((p) => p.material === parts[0]?.material) ? (parts[0]?.material ?? "None") : "Mixed";
  return (
    <>
      <h2>{folder?.name ?? `${parts.length} parts`}</h2>
      {folder && <p className="dim">Folder</p>}
      <Fact name="Parts" value={String(parts.length)} />
      <Fact name="Material" value={material} />
      <p className="dim">{parts.map((p) => p.name).join(", ")}</p>
      <p className="dim">Right-click it in the list to change them all.</p>
    </>
  );
}

/** The name of a plane or mate connector, and the size it was made with. */
function ReferenceForm({ reference: r, act }: { reference: Reference; act: Act }) {
  const save = (change: Partial<Reference>) => void act({ do: "setReference", reference: { ...r, ...change } });
  const { by } = r;
  return (
    <div className="form">
      <Field label="Name" value={r.name} onCommit={(name) => save({ name })} />
      {by.kind === "offset" && <Length label="Distance" value={by.distance} onCommit={(distance) => save({ by: { ...by, distance } })} />}
      {by.kind === "angle" && <Field label="Angle (°)" value={by.angle} onCommit={(angle) => save({ by: { ...by, angle } })} />}
      {by.kind === "mate" && ["X", "Y", "Z"].map((axis, i) => <Length key={axis} label={`Move ${axis}`} value={by.offset[i]} onCommit={(v) => save({ by: { ...by, offset: by.offset.map((o, k) => (k === i ? v : o)) as [string, string, string] } })} />)}
    </div>
  );
}

function VariableList({ variables, act, items }: { variables: Record<string, string>; act: Act; items: (name: string, value: string) => Item[] }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  return (
    <>
      <h2 className="next">Variables</h2>
      {Object.entries(variables).map(([n, v]) => (
        <div className="row" key={n} onContextMenu={menuFor(() => items(n, v))}>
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

type InspectorProps = {
  part: Part;
  view: View;
  act: Act;
  sketches: Drawing[];
  onShapes: (index: number) => void;
  onDraw: (sketch: Drawing) => void;
  menu: (part: Part, index: number) => Item[];
  /** Opens a feature that has a dialog of its own. */
  onMade: (index: number) => boolean;
  wanted?: number;
  onOpened: () => void;
  onError: (why: string) => void;
};

function Inspector({ part, view, act, sketches, onShapes, onDraw, menu, onMade, wanted, onOpened, onError }: InspectorProps) {
  const u = useUnits();
  const [step, setStep] = useState<number>();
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
  const openFeature = (i: number) => {
    const f = part.features[i];
    if (f.kind === "extrude") onShapes(i);
    else if (f.kind === "script") askScript(f.file, i, f.values);
    else if (!onMade(i)) setStep(i);
  };
  useEffect(() => {
    if (wanted === undefined) return;
    openFeature(wanted);
    onOpened();
  });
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
          <div key={i} onContextMenu={menuFor(() => menu(part, i))}>
            <div className={step === i ? "item on" : "item"}>
              <button className={after || part.suppressed?.includes(i) ? "grow off" : "grow"} onClick={() => (step === i ? setStep(undefined) : openFeature(i))}>
                <span className="grow">{part.names?.[i] ?? title(f)}</span>
                <span className={failed ? "bad" : "dim"}>{failed ? "Error" : part.suppressed?.includes(i) ? "Suppressed" : after ? "Not built" : summary(f, u)}</span>
              </button>
              {i > 0 && <button title="Delete" aria-label={`Delete ${part.names?.[i] ?? title(f)}`} onClick={() => (setStep(undefined), void act({ do: "removeFeature", part: id, index: i }))}>{icons.close}</button>}
            </div>
            {failed && <p className="bad">{failed}</p>}
            {step === i && fabricated(f) && <FabricatedForm feature={f} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} />}
            {step === i && f.kind === "derived" && (
              <div className="form">
                <button onClick={() => void api.derived(f.source.project, f.source.part, null).then((feature) => act({ do: "setFeature", part: id, index: i, feature }), (e) => onError(String(e)))}>Update from {f.source.project}</button>
              </div>
            )}
            {step === i && plain(f) && <FeatureForm feature={f} onChange={(feature) => void act({ do: "setFeature", part: id, index: i, feature })} />}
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
      {part.features.map((f, i) => f.kind === "frame" && <CutList key={i} feature={f} sketch={sketches.find((k) => k.id === f.sketch)} />)}
      {view.failure?.feature === null && <p className="bad">{view.failure.why}</p>}
      <div className="tools">
        {scripts.map((s) => <button key={s.file} onClick={() => (setStep(undefined), askScript(s.file, null))}>+ {s.name}</button>)}
      </div>
      <h2 className="next">Measured</h2>
      <Fact name="Size" value={u.size(view.size)} />
      <Fact name="Volume" value={u.volume(view.volume)} />
      <Fact name="Mass, solid" value={u.mass(view.mass)} />
      <button className="danger" onClick={() => void act({ do: "removePart", part: id })}>Delete part</button>
    </>
  );
}

const LENGTHS = { size: "Size", wall: "Wall", thickness: "Thickness", length: "Length", radius: "Bend radius", offset: "Offset", angle: "Bend angle (°)", k: "K factor" };

function FabricatedForm({ feature: f, onChange }: { feature: Fabricated; onChange: (feature: Fabricated) => void }) {
  return (
    <div className="form">
      {Object.entries(LENGTHS).map(([key, label]) => {
        const value = (f as unknown as Record<string, unknown>)[key];
        if (typeof value !== "string") return null;
        const save = (next: string) => onChange({ ...f, [key]: next } as Fabricated);
        return key === "angle" || key === "k" ? <Field key={key} label={label} value={value} onCommit={save} /> : <Length key={key} label={label} value={value} onCommit={save} />;
      })}
    </div>
  );
}

/** The bars of a frame by length, measured along the middle of each. */
function CutList({ feature: f, sketch }: { feature: Extract<Feature, { kind: "frame" }>; sketch?: Drawing }) {
  const u = useUnits();
  if (!sketch) return null;
  const at = new Map(sketch.points.map((p) => [p.id, p]));
  const rows = new Map<string, number>();
  for (const e of sketch.entities) {
    if (e.t !== "line" || e.cons) continue;
    const a = at.get(e.a)!, b = at.get(e.b)!;
    const length = u.round(String(Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 100) / 100));
    rows.set(length, (rows.get(length) ?? 0) + 1);
  }
  return (
    <>
      <h2 className="next">Cut list</h2>
      {[...rows].map(([length, count]) => <Fact key={length} name={`${count} × ${u.typed(f.size)} ${f.profile}`} value={length} />)}
      <p className="dim">Lengths are between the corners of the sketch.</p>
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

function FeatureForm({ feature: f, onChange }: { feature: Finishing; onChange: (feature: Finishing) => void }) {
  const round = f.kind === "fillet" || f.kind === "chamfer";
  return (
    <div className="form">
      {picksOf(f) ? <p className="dim">On {picksOf(f)}.</p> : round && <Choice label="Edges" value={f.edges} options={EDGES} onChange={(edges) => onChange({ ...f, edges })} />}
      {f.kind === "shell" && !f.faces?.length && !f.closed && <Choice label="Open side" value={f.open} options={[["top", "Top"], ["bottom", "Bottom"]]} onChange={(open) => onChange({ ...f, open })} />}
      <Options feature={f} set={onChange} />
    </div>
  );
}
