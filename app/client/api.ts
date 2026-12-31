/** What the CAD core (app/cad) sends and takes. The names match its Rust types. */
import { invoke } from "@tauri-apps/api/core";

/** A number or a formula, exactly as typed. */
export type Value = string;
export type Triple = [Value, Value, Value];

export type Shape =
  | { kind: "rect"; x: Value; y: Value; w: Value; h: Value; r: Value; inside: boolean }
  | { kind: "circle"; x: Value; y: Value; d: Value; inside: boolean };

export type Edges = "vertical" | "top" | "bottom" | "all";

export type Extrude = { kind: "extrude"; shapes: Shape[]; from: Value; depth: Value; cut: boolean };
export type SketchExtrude = { kind: "sketchExtrude"; sketch: string; from: Value; depth: Value; cut: boolean };

export type Plane = "top" | "front" | "right";
/** A sketch drawn on a face: in the space of that part. */
export type Frame = { part?: string; origin: Point; x: Point; normal: Point };
export type SketchPoint = { id: number; x: number; y: number; fixed?: boolean };
/** Points are named by their id. An arc runs counterclockwise from a to b around c. */
export type Entity = { id: number; cons?: boolean } & (
  | { t: "line"; a: number; b: number }
  | { t: "circle"; c: number; r: number }
  | { t: "arc"; c: number; a: number; b: number }
  | { t: "ellipse"; c: number; rx: number; ry: number; rot: number; a?: number; b?: number }
  | { t: "bezier" | "spline"; ids: number[] }
  | { t: "point"; c: number }
);
export type ConstraintKind = "horiz" | "vert" | "par" | "perp" | "equal";
export type Constraint = { t: ConstraintKind; e: number; f?: number };
export type Dimension = { id: number; t: "len" | "pp" | "dia" | "rad" | "angle"; v: number; e?: number; f?: number; a?: number; b?: number; at: [number, number] };
/** A reference image on a plane or a face, to draw over. Its file is in the project. */
export type Picture = {
  id: string; name: string; file: string; plane: Plane; on?: Frame; reference?: string;
  /** The middle on the plane and the width, in mm. The height follows the ratio. */
  x: number; y: number; w: number; ratio: number; angle: number;
  opacity: number; offset: number; through: boolean; flipX: boolean; flipY: boolean; locked: boolean;
};
export type Sketch = { id: string; name: string; plane: Plane; on?: Frame; reference?: string; points: SketchPoint[]; entities: Entity[]; constraints: Constraint[]; dimensions: Dimension[] };

export type Op = "new" | "add" | "remove" | "intersect";
export type FaceAt = { normal: Point; offset: number; at: Point };
/** `face` is its place in the mesh. A round face has a zero normal. */
export type FaceRef = { part: string; normal: Point; offset: number; at: Point; face?: number };
/** `regions` are points inside the picked ones; none is every outline. */
export type Profile = { kind: "sketch"; sketch: string; regions?: [number, number][] } | { kind: "face"; face: FaceRef };
export type PointRef = { part: string; at: Point };
export type Axis = { kind: "world"; axis: "x" | "y" | "z" } | { kind: "line"; sketch: string; entity: number } | { kind: "edge"; part: string; at: Point };
export type Until = { kind: "next"; parts?: string[] } | { kind: "face"; face: FaceRef } | { kind: "part"; part: string } | { kind: "vertex"; vertex: PointRef };
export type Thin = { wall: "one" | "two" | "mid"; t1: Value; t2?: Value; flip?: boolean };
export type MadeBody = { thin?: Thin; surface?: boolean };
export type ProfileExtrude = MadeBody & {
  kind: "profileExtrude"; profiles: Profile[]; op: Op; depth: Value; reverse?: boolean; through?: boolean;
  until?: Until; endOffset?: Value; direction?: Axis; startOffset?: Value; symmetric?: boolean;
  second?: { through?: boolean; depth?: Value }; draft?: { angle: Value; outward?: boolean };
};
export type Path = { kind: "sketch"; sketch: string } | { kind: "edges"; part: string; points: Point[] };
export type Control = { kind: "none" | "keep" } | { kind: "faces"; face: FaceRef } | { kind: "direction"; axis: Axis };
export type Condition = { leave: "normal" | "tangent" | "along"; magnitude: Value; axis?: Axis };
export type Revolve = MadeBody & { kind: "revolve"; profiles: Profile[]; op: Op; axis: Axis; angle?: Value; until?: Until; endOffset?: Value; reverse: boolean; symmetric: boolean; second?: Value };
export type Sweep = MadeBody & { kind: "sweep"; profiles: Profile[]; op: Op; path: Path; control?: Control; twist?: { by: "turns" | "angle" | "pitch"; value: Value }; endScale?: Value; reverse: boolean; full: boolean };
export type Loft = MadeBody & { kind: "loft"; profiles: Profile[]; op: Op; start?: Condition; end?: Condition; turn?: Value; path?: Path };
export type Thicken = { kind: "thicken"; faces: FaceRef[]; surfaces: string[]; op: Op; t1: Value; t2?: Value; mid: boolean; reverse: boolean };
export type EnclosePlane = { kind: "world"; plane: Plane } | { kind: "sketch"; sketch: string };
export type Enclose = { kind: "enclose"; planes: EnclosePlane[]; faces: FaceRef[]; parts: string[]; op: Op };
export type Rib = { kind: "rib"; sketch: string; op: Op; parts: string[]; thickness: Value; normal: boolean; reverse: boolean; draft?: Value; extend: boolean };

export type PlaneRef = { kind: "top" | "front" | "right" } | { kind: "face"; normal: Point; offset: number; reference?: string };
export type AxisRef = { kind: "x" | "y" | "z" } | { kind: "line"; at: Point; dir: Point; reference?: string };
export type Definition =
  | { kind: "offset"; from: PlaneRef; distance: Value }
  | { kind: "mid"; a: PlaneRef; b: PlaneRef }
  | { kind: "threePoints"; a: Point; b: Point; c: Point }
  | { kind: "normal"; at: Point; axis: AxisRef }
  | { kind: "angle"; axis: AxisRef; from: PlaneRef; angle: Value }
  | { kind: "through"; from: PlaneRef; at: Point }
  | { kind: "mate"; at: Point; axis: AxisRef; offset: Triple; flip: boolean; turn: Value };
/** A plane or a mate connector: how it was made, and where that puts it. */
export type Reference = { id: string; name: string; by: Definition; frame?: Frame };
export type Move =
  | { kind: "translate"; x: Value; y: Value; z: Value }
  | { kind: "along"; axis: AxisRef; distance: Value }
  | { kind: "rotate"; axis: AxisRef; angle: Value }
  | { kind: "scale"; x: Value; y: Value; z: Value; about: Point }
  | { kind: "mirror"; plane: PlaneRef }
  | { kind: "points"; from: Point; to: Point }
  | { kind: "free"; x: Value; y: Value; z: Value; rx: Value; ry: Value; rz: Value; about: Point };
export type Direction = { axis: AxisRef; distance: Value; count: Value };
export type Layout =
  | { kind: "linear"; first: Direction; second?: Direction; centered: boolean }
  | { kind: "circular"; axis: AxisRef; angle: Value; count: Value; equal: boolean; centered: boolean }
  | { kind: "curve"; sketch: string; count: Value; spacing?: Value; tangent: boolean }
  | { kind: "mirror"; plane: PlaneRef };
export type Combine = "union" | "subtract" | "intersect";

/** A line of the parts list: a part by its id, or a folder. */
export type Node = string | { id: string; name: string; items: Node[] };
export type Composite = { id: string; name: string; parts: string[]; closed: boolean };
/** A part of another project as it was when brought in. The core reads the rest. */
export type Derived = { project: string; part: string; parts: Part[]; sketches?: Sketch[]; variables?: Variables };

export type Feature =
  | { kind: "derived"; source: Derived }
  | { kind: "pattern"; of: number[]; layout: Layout }
  | { kind: "transform"; by: Move }
  | { kind: "copy"; part: string; moves?: Move[] }
  | { kind: "boolean"; op: Combine; tools: { part: string; at: Triple; features?: Feature[] }[]; clearance?: Value }
  | { kind: "split"; plane: PlaneRef; back: boolean }
  | ProfileExtrude
  | Revolve
  | Sweep
  | Loft
  | Thicken
  | Enclose
  | Rib
  | { kind: "join"; part: string; at: Triple; features: Feature[] }
  | Extrude
  | SketchExtrude
  | { kind: "hole"; x: Value; y: Value; diameter: Value }
  | { kind: "frame"; sketch: string; profile: string; size: Value; wall: Value; corner: string }
  | { kind: "endCap"; faces: FaceAt[]; thickness: Value }
  | { kind: "gusset"; faces: FaceAt[]; size: Value; thickness: Value }
  | { kind: "sheetMetal"; sketch: string; regions?: [number, number][]; thickness: Value; k: Value }
  | { kind: "flange"; at: Point; length: Value; angle: Value; radius: Value }
  | { kind: "jog"; at: Point; offset: Value; length: Value; radius: Value }
  | { kind: "fillet"; edges: Edges; radius: Value; points?: Point[]; faces?: FaceAt[] }
  | { kind: "chamfer"; edges: Edges; size: Value; points?: Point[]; faces?: FaceAt[] }
  | { kind: "shell"; open: "top" | "bottom"; thickness: Value; faces?: FaceAt[]; outward?: boolean; closed?: boolean }
  | {
      kind: "holes"; sketch: string; points: number[]; hole: "drilled" | "clearance" | "tapped" | "insert"; style: "simple" | "counterbore" | "countersink";
      size: string; fit: "close" | "normal" | "loose"; diameter: Value; end: "blind" | "through" | "next"; depth: Value; tip: "drill" | "flat";
      cbDiameter: Value; cbDepth: Value; csDiameter: Value; allowance: Value;
    }
  | { kind: "thread"; face: FaceAt; pitch: Value; length: Value; chamfer?: boolean; undercut?: boolean; allowance: Value }
  | { kind: "blend"; first: FaceAt[]; second: FaceAt[]; radius: Value }
  | { kind: "draft"; neutral: FaceAt; faces: FaceAt[]; angle: Value; flip?: boolean }
  | { kind: "moveFace"; faces: FaceAt[]; distance: Value; by?: Triple }
  | { kind: "deleteFace"; faces: FaceAt[] }
  | { kind: "replaceFace"; faces: FaceAt[]; with: FaceAt; offset: Value }
  | { kind: "modifyFillet"; faces: FaceAt[]; radius: Value }
  | { kind: "script"; file: string; name: string; values: Record<string, string>; made: Feature[]; error?: string };

export type Part = { id: string; name: string; material: string; color: string; at: Triple; features: Feature[]; names?: Record<number, string>; suppressed?: number[] };
export type Variables = Record<string, Value>;
/** Something picked for a curve or a surface. `at` is a point on the face or edge; none is all of it. */
export type Source = { of: string; at?: Point; face?: boolean };
/** A curve or a surface. */
export type Body = { id: string; name: string; tool: string; picks: Source[][]; values: Record<string, string> };
export type Document = { name: string; description: string; materials?: string[]; variables: Variables; parts: Part[]; sketches?: Sketch[]; images?: Picture[]; bodies?: Body[]; references?: Reference[]; composites?: Composite[]; outline?: Node[]; copies?: { id: string; of: string; at: Triple }[] };

export type Face = { first: number; count: number; flat: boolean; normal: Point; offset: number };
/** `kind`: 0 a straight edge, 1 a circle, 2 another curve. */
export type Edge = { count: number; kind: 0 | 1 | 2; center: Point };
export type Mesh = { points: number[]; normals: number[]; triangles: number[]; lines: number[]; faces: Face[]; edges: Edge[] };
export type Preview = { document: Document; parts: View[]; hits: string[]; error: string | null };
export type Failure = { feature: number | null; why: string };
export type View = {
  id: string;
  mesh: Mesh | null;
  volume: number;
  mass: number;
  size: [number, number, number];
  at: [number, number, number];
  failure: Failure | null;
  /** It has no inside. */
  surface?: boolean;
};

/** Weights in grams. `scale` is spool and filament together, when last weighed. */
export type Spool = {
  id: string;
  name: string;
  material: string;
  color: string;
  net: number;
  cardboard: boolean;
  tare: number;
  scale: number;
  used: { what: string; grams: number; when: number }[];
};

/** `branch` is null while an older version is open. */
export type Position = { hash: string; branch: string | null };
export type Version = { hash: string; parents: string[]; message: string; when: number; branches: string[]; tags: string[] };
export type Tag = { name: string; hash: string };
export type Export = { file: string; hash: string; when: number };

/** Each has its own history. */
export type Area = "design" | "assembly";
export type Step = { hash: string; message: string; when: number };
/** The first `done` of the list are in the open version. `back` and `forward` are where the buttons go. */
export type Steps = { list: Step[]; done: number; back: number | null; forward: number | null };
/** A repo on GitHub, and what is in it. */
export type Remote = { name: string; url: string; public: boolean; holds: "nothing" | "project" | "files" };
export type Account = { login: string; repos: Remote[] };
export type Details = { name: string; description: string; materials: string[] };
export type Place =
  | { kind: "keep" | "local" }
  | { kind: "existing"; repo: Remote }
  | { kind: "new"; name: string; public: boolean }
  | { kind: "visibility"; public: boolean };
export type Card = { id: string; path: string; name: string; description: string; materials: string[]; repo: string | null; unsent: boolean; position: Position | null; when: number; failure: string | null };

export type Snapshot = {
  id: string;
  path: string;
  document: Document;
  position: Position;
  versions: Version[];
  branches: string[];
  tags: Tag[];
  design: Steps;
  assembly: Steps;
  exports: Export[];
  parts: View[];
  copies: { id: string; of: string; at: [number, number, number] }[];
};

export type Command =
  | { do: "pattern"; parts: string[]; of: number[]; layout: Layout; separate: boolean }
  | { do: "transform"; parts: string[]; by: Move; copy: boolean }
  | { do: "boolean"; op: Combine; tools: string[]; targets: string[]; clearance?: Value; keep: boolean }
  | { do: "split"; parts: string[]; plane: PlaneRef; keep?: "front" | "back" }
  | { do: "deleteParts"; parts: string[] }
  | { do: "setReference"; reference: Reference }
  | { do: "removeReference"; reference: string }
  | { do: "setComposite"; composite: Composite }
  | { do: "removeComposite"; composite: string }
  | { do: "describe"; name: string; description: string }
  | { do: "addPart"; name: string; material: string; color: string; feature: Feature }
  | { do: "removePart"; part: string }
  | { do: "removeParts"; parts: string[] }
  | { do: "setParts"; parts: string[]; material?: string; color?: string }
  | { do: "arrange"; outline: Node[] }
  | { do: "renamePart"; part: string; name: string }
  | { do: "setMaterial"; part: string; material: string }
  | { do: "setColor"; part: string; color: string }
  | { do: "movePart"; part: string; at: Triple }
  | { do: "addCopy"; part: string; at: Triple }
  | { do: "moveCopy"; copy: string; at: Triple }
  | { do: "removeCopy"; copy: string }
  | { do: "addFeature"; part: string; feature: Feature }
  | { do: "setFeature"; part: string; index: number; feature: Feature }
  | { do: "removeFeature"; part: string; index: number }
  | { do: "make"; feature: Feature; scope: string[]; name: string; material: string; color: string }
  | { do: "addImage" | "setImage"; image: Picture }
  | { do: "removeImage"; image: string }
  | { do: "addSketch"; sketch: Sketch }
  | { do: "setSketch"; sketch: Sketch }
  | { do: "removeSketch"; sketch: string }
  | { do: "addBody"; body: Body }
  | { do: "setBody"; body: Body }
  | { do: "removeBody"; body: string }
  | { do: "setVariable"; name: string; value: Value }
  | { do: "removeVariable"; name: string }
  | { do: "renameVariable"; name: string; to: string }
  | { do: "renameFeature"; part: string; index: number; name: string }
  | { do: "suppress"; part: string; index: number; on: boolean }
  | { do: "rollTo"; part: string; index: number };

export type ScriptParam = { name: string; type: "length" | "count" | "text" | "choice"; start: string; options: string[] };
export type ScriptAction = { kind: "action"; name: string; where: "bar" | "part"; params: ScriptParam[]; enabled: boolean; path: number[] };
export type Entry = { kind: "separator" } | { kind: "motion"; name: string } | { kind: "feature"; name: string; params: ScriptParam[] } | { kind: "view"; name: string } | { kind: "menu"; name: string; where: "bar" | "part"; items: Entry[] } | ScriptAction;
export type Menus = { menus: { file: string; entry: Entry }[]; errors: { file: string; why: string }[] };
export type Call = { file: string; path: number[]; values: Record<string, string>; part: string | null };

export type Sources = { files: { name: string; text: string }[]; types: string; tools: string | null };

export type Point = [number, number, number];
export type ViewItem =
  | ScriptAction
  | { kind: "text"; text: string }
  | { kind: "slider"; label: string; min: number; max: number; value: number; path: number[] }
  | { kind: "toggle"; label: string; value: boolean; path: number[] };
export type Drawn =
  | { kind: "panel"; title: string; corner: string; items: ViewItem[] }
  | { kind: "label"; at: Point; text: string }
  | { kind: "pin"; at: Point; action: ScriptAction }
  | { kind: "dimension"; from: Point; to: Point; text: string };
export type ScriptView = { file: string; name: string; state: unknown; items: Drawn[] };
export type Views = { views: ScriptView[]; errors: { file: string; why: string }[] };
export type ViewEvent = { file: string; path: number[]; value: string; values: Record<string, string>; part: string | null; state: unknown };

export type Motion = { seconds: number; frames: Record<string, [number, number, number]>[] };

export type IssueFile = { path: string; text: string };
export type Board = { repository: string; issues: IssueFile[]; waiting: IssueFile[]; offline: string | null; fetched: number | null };
export type Draft = { kind: string; priority: string; area: string; summary: string; description: string; steps: string; expected: string; actual: string; place: string; tab: string; project: string };
export type Edit = { path: string; base: string; kind: string; status: string; priority: string; area: string; summary: string; resolution: string; description: string; steps: string; expected: string; actual: string };
export type Filed = { path: string; id: string | null };

export const api = {
  issues: (fetch: boolean) => invoke<Board>("issues_board", { fetch }),
  createIssue: (draft: Draft) => invoke<Filed>("issues_create", { draft }),
  updateIssue: (edit: Edit) => invoke<Filed>("issues_update", { edit }),
  environment: () => invoke<string>("issues_environment"),
  addImage: (id: string, seen: string, image: Picture, data: string) => invoke<Snapshot>("add_image", { id, seen, image, data }),
  image: (id: string, file: string) => invoke<string>("image", { id, file }),
  clipboardImage: () => invoke<string | null>("clipboard_image"),
  issueImage: (link: string) => invoke<string>("issues_image", { link }),
  scriptMotion: (id: string, file: string) => invoke<Motion>("script_motion", { id, file }),
  scriptFeature: (id: string, seen: string, part: string, index: number | null, file: string, values: Record<string, string>) =>
    invoke<Snapshot>("script_feature", { id, seen, part, index, file, values }),
  scriptViews: (id: string, tab: string, part: string | null, states: Record<string, unknown>) => invoke<Views>("script_views", { id, tab, part, states }),
  viewEvent: (id: string, seen: string, event: ViewEvent) =>
    invoke<{ snapshot: Snapshot | null; state: unknown; messages: string[] }>("view_event", { id, seen, event }),
  scriptSources: (id: string) => invoke<Sources>("script_sources", { id }),
  writeScript: (id: string, seen: string, name: string, text: string | null) => invoke<Snapshot>("write_script", { id, seen, name, text }),
  scripts: (id: string, part: string | null) => invoke<Menus>("scripts", { id, part }),
  startScripts: (id: string) => invoke<string>("start_scripts", { id }),
  runScript: (id: string, seen: string, call: Call) => invoke<{ snapshot: Snapshot; messages: string[] }>("run_script", { id, seen, call }),
  projects: () => invoke<Card[]>("projects"),
  preview: (id: string) => invoke<[Document, View[]]>("preview", { id }),
  tryOut: (id: string, command: Command) => invoke<Preview>("try_out", { id, command }),
  without: (id: string, sketch: string) => invoke<[Document, View[]]>("without", { id, sketch }),
  look: (id: string, hash: string) => invoke<[Document, View[]]>("look", { id, hash }),
  restore: (id: string, seen: string, hash: string) => invoke<Snapshot>("restore", { id, seen, hash }),
  branchAt: (id: string, hash: string, name: string) => invoke<Snapshot>("branch_at", { id, hash, name }),
  create: (details: Details, place: Place) => invoke<string>("create", { details, place }),
  configure: (id: string, details: Details, place: Place) => invoke<null>("configure", { id, details, place }),
  repos: () => invoke<Account>("repos"),
  open: (id: string) => invoke<Snapshot>("open", { id }),
  run: (id: string, seen: string, command: Command) => invoke<Snapshot>("run", { id, seen, command }),
  roll: (id: string, seen: string, area: Area, to: number) => invoke<Snapshot>("roll", { id, seen, area, to }),
  tag: (id: string, seen: string, name: string) => invoke<Snapshot>("tag", { id, seen, name }),
  tagAt: (id: string, hash: string, name: string) => invoke<Snapshot>("tag_at", { id, hash, name }),
  duplicate: (id: string) => invoke<string>("duplicate", { id }),
  delete: (id: string) => invoke<null>("delete", { id }),
  openFolder: (id: string) => invoke<null>("open_folder", { id }),
  copyText: (text: string) => invoke<null>("copy_text", { text }),
  switch: (id: string, branch: string) => invoke<Snapshot>("switch", { id, branch }),
  openVersion: (id: string, hash: string) => invoke<Snapshot>("open_version", { id, hash }),
  branch: (id: string, name: string) => invoke<Snapshot>("branch", { id, name }),
  branchFrom: (id: string, tag: string) => invoke<Snapshot>("branch_from", { id, tag }),
  export: (id: string, part: string | null, format: "step" | "stl" | "flatStep" | "flatStl") => invoke<string>("export", { id, part, format }),
  materials: () => invoke<[string, number][]>("materials"),
  derived: (id: string, part: string, hash: string | null) => invoke<Feature>("derived", { id, part, hash }),
  sources: (id: string) => invoke<[Document, Tag[]]>("sources", { id }),
  spools: () => invoke<Spool[]>("spools"),
  saveSpool: (spool: Spool) => invoke<Spool[]>("save_spool", { spool }),
  removeSpool: (spool: string) => invoke<Spool[]>("remove_spool", { spool }),
  useFilament: (spool: string, what: string, grams: number) => invoke<Spool[]>("use_filament", { spool, what, grams }),
  evaluate: (variables: Variables, values: Value[]) =>
    invoke<({ Ok: number } | { Err: string })[]>("evaluate", { variables, values }),
};
