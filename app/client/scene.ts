/** The 3D view. It only draws the meshes that the CAD core sends: no geometry is worked out here. */
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import type { Document, FaceRef, Mesh, Plane, Point, View, Motion } from "./api";
import { setting } from "./settings/store";
import { Camera, facing, prefs, VIEWS, type Side, type Style } from "./view/camera";
import { softness, Tilt, type Bands } from "./view/tilt";
import { Cube } from "./view/cube";

/** What is under the pointer. */
export type Hit =
  | { kind: "plane"; plane: Plane }
  | { kind: "region"; key: string }
  | { kind: "face"; ref: FaceRef }
  | { kind: "edge"; part: string; at: Point }
  /** `at` is where it was hit, on a face that is not flat. */
  | { kind: "part"; part: string; at?: Point }
  | { kind: "point"; key: string };
/** A closed region of a sketch: its outline, then its holes. */
export type Region = { key: string; loops: Point[][]; on: boolean };
/** What can be pointed at, and what happens then. */
export type Picking = {
  planes: boolean;
  regions: Region[];
  faces: FaceRef[];
  /** Whether single edges can be pointed at, and the picked ones, each by the point in its middle. */
  edges?: boolean;
  picked?: EdgeAt[];
  /** Whether curved faces can be picked. */
  rounds?: boolean;
  /** Sketch points that can be picked. */
  points?: { key: string; at: Point; on: boolean }[];
  /** Point at these parts, not at the ones shown: a preview changes what is shown. */
  base?: Shown[];
  onHit: (hit: Hit | undefined) => void;
  onDouble?: (hit: Hit) => void;
  label: (hit: Hit) => string;
};

export type EdgeAt = { part: string; at: Point };

/** The edges of a mesh, each with the point in its middle, which is on the true edge. */
export function edgesOf(mesh: Mesh) {
  let first = 0;
  return mesh.edges.map(({ count }) => {
    const value = (i: number) => new THREE.Vector3().fromArray(mesh.lines, i * 3);
    const points = [value(first), ...Array.from({ length: count }, (_, i) => value(first + i * 2 + 1))];
    first += count * 2;
    const middle = count === 1 ? points[0].clone().lerp(points[1], 0.5) : points[Math.floor(count / 2)];
    return { points, at: middle.toArray().map((v) => Math.round(v * 1e4) / 1e4) as Point };
  });
}

const sameAt = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-2;

/** The curves of a sketch: each pair of points is a line. */
export type Lines = { points: [number, number, number][]; on: boolean };

/** `ghost`: only its edges, dashed, for a part that is not in what is shown. */
export type Shown = { view: View; color: string; on?: boolean; ghost?: boolean; sheet?: boolean };
export const shownOf = (document: Document, views: View[], hidden?: Set<string>, picked?: string | string[]): Shown[] => {
  const on = new Set([picked].flat());
  return views.flatMap((view): Shown[] => {
    const part = document.parts.find((p) => p.id === view.id);
    const body = document.bodies?.find((b) => b.id === view.id);
    if (!view.mesh || hidden?.has(view.id) || !(part || body)) return [];
    // Surfaces are blue, curves (which have no triangles) orange.
    const color = part?.color ?? (view.mesh.triangles.length ? "#6fa8d6" : "#ffa94d");
    return [{ view, color, on: on.has(view.id), sheet: !!body }];
  });
};

function model({ view, color, on, ghost, sheet }: Shown, style: Style = "edges") {
  const mesh = view.mesh!;
  const group = new THREE.Group();
  group.name = view.id;
  group.position.set(...view.at);
  group.userData.rest = view.at;
  const faces = new THREE.BufferGeometry();
  faces.setAttribute("position", new THREE.Float32BufferAttribute(mesh.points, 3));
  faces.setAttribute("normal", new THREE.Float32BufferAttribute(mesh.normals, 3));
  faces.setIndex(mesh.triangles);
  const body = new THREE.Mesh(
    faces,
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, emissive: on ? new THREE.Color(setting("appearance.accent")).multiplyScalar(0.4) : "#000000", polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: style === "translucent", opacity: style === "translucent" ? 0.45 : 1, depthWrite: style !== "translucent", side: sheet || view.surface ? THREE.DoubleSide : THREE.FrontSide }),
  );
  body.userData.part = view.id;
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", new THREE.Float32BufferAttribute(mesh.lines, 3));
  if (ghost) {
    const lines = new THREE.LineSegments(edges, new THREE.LineDashedMaterial({ color: "#f75464", dashSize: 3, gapSize: 2, depthTest: false }));
    lines.computeLineDistances();
    faces.dispose();
    (body.material as THREE.Material).dispose();
    group.add(lines);
    return group;
  }
  group.add(body);
  const curve = !mesh.triangles.length;
  const ink = on ? new THREE.Color(setting("appearance.accent")).lerp(new THREE.Color("#ffffff"), 0.6) : curve ? color : "#101114";
  if (style !== "shaded" || on || curve) group.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: ink })));
  else edges.dispose();
  // The edges behind the faces, faintly, over everything.
  if (style === "hidden") group.add(new THREE.LineSegments(edges.clone(), new THREE.LineBasicMaterial({ color: "#808691", depthTest: false, transparent: true, opacity: 0.45 })));
  return group;
}

function dispose(group: THREE.Object3D) {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
}

function stage() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555a66, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-150, -260, 400);
  scene.add(sun);
  return scene;
}

/** The triangles of the flat face that `ref` names. */
function faceAt(mesh: Mesh, ref: FaceRef) {
  const corner = (i: number) => new THREE.Vector3().fromArray(mesh.points, mesh.triangles[i] * 3);
  const at = new THREE.Vector3(...ref.at), normal = new THREE.Vector3(...ref.normal);
  const round = !normal.lengthSq();
  let best: { d: number; corners: THREE.Vector3[] } | undefined;
  for (const f of mesh.faces) {
    if (round ? f.flat : !f.flat || normal.dot(new THREE.Vector3(...f.normal)) < 0.999999 || Math.abs(f.offset - ref.offset) > 1e-3) continue;
    const corners = Array.from({ length: f.count * 3 }, (_, i) => corner(f.first * 3 + i));
    let d = Infinity;
    for (let i = 0; i < corners.length; i += 3) {
      d = Math.min(d, new THREE.Triangle(corners[i], corners[i + 1], corners[i + 2]).closestPointToPoint(at, new THREE.Vector3()).distanceTo(at));
    }
    if (!best || d < best.d) best = { d, corners };
  }
  return best && (!round || best.d < 0.2) ? best.corners : undefined;
}

const tint = (color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/** A flat region with holes, in space. */
function region({ loops, on, key }: Region) {
  const all = loops.flat().map((p) => new THREE.Vector3(...p));
  // Triangulated in the plane of the region.
  const o = all[0], x = all[1].clone().sub(o).normalize();
  let n = new THREE.Vector3();
  for (let i = 2; i < all.length && n.lengthSq() < 1e-6; i++) n = x.clone().cross(all[i].clone().sub(o));
  const y = n.normalize().cross(x);
  const flat = loops.map((l) => l.map((p) => new THREE.Vector3(...p).sub(o)).map((v) => new THREE.Vector2(v.dot(x), v.dot(y))));
  const triangles = THREE.ShapeUtils.triangulateShape([...flat[0]], flat.slice(1).map((l) => [...l]));
  const geometry = new THREE.BufferGeometry().setFromPoints(all);
  geometry.setIndex(triangles.flat());
  const mesh = new THREE.Mesh(geometry, tint(on ? "#ffc66d" : "#3a9d5d", on ? 0.6 : 0.22));
  mesh.userData.region = key;
  return mesh;
}

export class Viewport {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private scene = stage();
  private camera: Camera;
  private cube: Cube;
  private parts = new THREE.Group();
  private waiting = 0;
  private tilt = new Tilt();
  private bands?: Bands;
  private framed = false;
  private playing = 0;
  private floor!: THREE.Object3D;
  /** Lines that script views draw, such as sizes. */
  private marks = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#ffc66d", depthTest: false }));
  private listeners = new Set<() => void>();
  private sketches = new THREE.Group();
  private pictures = new THREE.Group();
  private textures = new Map<string, THREE.Texture>();
  private choices = new THREE.Group();
  private fills = new THREE.Group();
  private marked = new THREE.Group();
  /** Not drawn: what is pointed at while the parts shown are a preview. */
  private under = new THREE.Group();
  private shown: Shown[] = [];
  private base?: Shown[];
  private selected: FaceRef[] = [];
  private hovered?: FaceRef;
  private edgesPicked: EdgeAt[] = [];
  private edgeUnder?: EdgeAt;
  private rounds = false;
  private points: NonNullable<Picking["points"]> = [];
  private edgesOn = false;
  private planesShown = false;
  onHit?: (hit: Hit | undefined) => void;
  onDouble?: (hit: Hit) => void;
  onMenu?: (hit: Hit | undefined, at: { x: number; y: number }) => void;
  onHover?: (hit: Hit | undefined, at: [number, number]) => void;
  private resize: ResizeObserver;

  constructor(private box: HTMLElement, cube: HTMLElement, onPick: (part: string | undefined) => void) {
    const canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    box.append(canvas);
    this.camera = new Camera(() => this.draw());
    this.cube = new Cube(cube, (turn) => this.camera.go({ turn }), (x, y) => this.camera.rotate(x, y));
    // Half see-through gray, so that it reads on a dark view and on a light one.
    const grid = new THREE.GridHelper(400, 40, "#808691", "#808691");
    Object.assign(grid.material, { transparent: true, opacity: 0.25 });
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.02;
    this.marks.renderOrder = 1;
    this.marks.frustumCulled = false;
    this.floor = grid;
    this.scene.add(grid, this.parts, this.marks, this.pictures, this.sketches, this.choices, this.fills, this.marked);
    this.resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.draw();
    });
    this.resize.observe(box);
    // Before there is a part to frame: something to see, not the middle of nothing.
    if (box.clientHeight) this.camera.aspect = box.clientWidth / box.clientHeight;
    this.camera.go(this.camera.framing(this.parts), false);

    const bodies = () => this.parts.children.map((g) => g.children[0]).filter((o) => o instanceof THREE.Mesh);
    const ray = (e: MouseEvent) => {
      const at = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - at.left) / at.width) * 2 - 1, 1 - ((e.clientY - at.top) / at.height) * 2), this.camera.lens);
      return ray;
    };
    // A click picks; a drag with the left or right button turns the view, with the middle one (or Ctrl and right) moves it.
    let down: { x: number; y: number; last: [number, number]; moved: boolean; pan: boolean; pivot: THREE.Vector3 } | undefined;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      const pivot = ray(e).intersectObjects(bodies(), false)[0]?.point ?? this.camera.target.clone();
      down = { x: e.clientX, y: e.clientY, last: [e.clientX, e.clientY], moved: false, pan: e.button === 1 || (e.button === 2 && e.ctrlKey), pivot };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!down) return;
      down.moved ||= Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;
      if (!down.moved) return;
      const [x, y] = [e.clientX - down.last[0], e.clientY - down.last[1]];
      down.last = [e.clientX, e.clientY];
      if (down.pan) this.camera.pan(x, y, box.clientHeight);
      else this.camera.rotate(x * 0.008, y * 0.008, down.pivot);
    });
    canvas.addEventListener("pointerup", (e) => {
      const was = down;
      down = undefined;
      if (!was || was.moved || e.button !== 0) return;
      const hit = this.at(e);
      if (this.onHit) return this.onHit(hit);
      onPick(hit?.kind === "face" ? hit.ref.part : hit?.kind === "part" ? hit.part : undefined);
    });
    // A right drag turns the view, so the menu waits until the button is up where it went down.
    // WebKitGTK sends `contextmenu` on the way down, and does not always say which button came up.
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (e.ctrlKey) return;
      window.addEventListener(
        "mouseup",
        (up) => {
          if (Math.hypot(up.clientX - e.clientX, up.clientY - e.clientY) <= 4) this.onMenu?.(this.at(e), { x: e.clientX, y: e.clientY });
        },
        { once: true, capture: true },
      );
    });
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const at = canvas.getBoundingClientRect();
        this.camera.zoom(Math.exp(e.deltaY * 0.001), e.clientX - at.left - at.width / 2, at.height / 2 - (e.clientY - at.top), at.height);
      },
      { passive: false },
    );
    canvas.addEventListener("dblclick", (e) => {
      const hit = this.at(e);
      if (hit) this.onDouble?.(hit);
    });
    const hover = (e?: PointerEvent) => {
      if (!this.onHover) return;
      const hit = e && !e.buttons ? this.at(e) : undefined;
      const box = canvas.getBoundingClientRect();
      this.onHover(hit, e ? [e.clientX - box.left, e.clientY - box.top] : [0, 0]);
      this.hovered = hit?.kind === "face" ? hit.ref : undefined;
      this.edgeUnder = hit?.kind === "edge" ? hit : undefined;
      for (const plane of this.choices.children as THREE.Mesh[]) {
        (plane.material as THREE.MeshBasicMaterial).opacity = hit?.kind === "plane" && hit.plane === plane.userData.plane ? 0.4 : 0.18;
      }
      this.mark();
    };
    canvas.addEventListener("pointermove", hover);
    canvas.addEventListener("pointerleave", () => hover());
  }

  private at(e: MouseEvent): Hit | undefined {
    const at = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - at.left) / at.width) * 2 - 1, 1 - ((e.clientY - at.top) / at.height) * 2), this.camera.lens);
    this.under.updateMatrixWorld();
    const groups = this.base ? this.under : this.parts;
    const bodies = groups.children.map((g) => g.children[0]).filter((o) => o instanceof THREE.Mesh);
    const [body] = ray.intersectObjects(bodies, false);
    const [plane] = this.planesShown ? ray.intersectObjects(this.choices.children, false) : [];
    const [fill] = ray.intersectObjects(this.fills.children, false);
    const near = Math.min(body?.distance ?? Infinity, plane?.distance ?? Infinity);
    const dot = this.points.find((p) => {
      const on = this.project(p.at);
      return on && Math.hypot(e.clientX - at.left - on[0], e.clientY - at.top - on[1]) < 9;
    });
    if (dot) return { kind: "point", key: dot.key };
    const edge = this.edgesOn ? this.edgeNear(e, ray, groups, bodies) : undefined;
    if (edge) return edge;
    // A region lies on its face, so it wins a tie.
    if (fill && fill.distance <= near + 0.1) return { kind: "region", key: fill.object.userData.region };
    if (plane && plane.distance === near) return { kind: "plane", plane: plane.object.userData.plane };
    if (!body) return undefined;
    const part: string = body.object.userData.part;
    const mesh = (this.base ?? this.shown).find((s) => s.view.id === part)?.view.mesh;
    const index = mesh?.faces.findIndex((f) => body.faceIndex! >= f.first && body.faceIndex! < f.first + f.count) ?? -1;
    const face = mesh?.faces[index];
    const local = body.point.clone().sub(body.object.parent!.position);
    const point = local.toArray().map((v) => Math.round(v * 1e4) / 1e4) as Point;
    if (!face || (!face.flat && !this.rounds)) return { kind: "part", part, at: point };
    return { kind: "face", ref: { part, normal: face.normal, offset: face.offset, at: point, face: index } };
  }

  /** The edge within a few pixels of the pointer, unless the model hides it. */
  private edgeNear(e: MouseEvent, ray: THREE.Raycaster, groups: THREE.Group, bodies: THREE.Object3D[]): Hit | undefined {
    const box = this.renderer.domElement.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const found: { d: number; hit: Hit; point: THREE.Vector3 }[] = [];
    for (const group of groups.children) {
      const mesh = (this.base ?? this.shown).find((s) => s.view.id === group.name)?.view.mesh;
      if (!mesh) continue;
      for (const edge of edgesOf(mesh)) {
        const world = edge.points.map((p) => p.clone().add(group.position));
        const screen = world.map((p) => this.project(p.toArray()));
        let best: { d: number; point: THREE.Vector3 } | undefined;
        for (let i = 0; i + 1 < world.length; i++) {
          const a = screen[i], b = screen[i + 1];
          if (!a || !b) continue;
          const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
          const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
          const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
          if (d < 7 && (!best || d < best.d)) best = { d, point: world[i].clone().lerp(world[i + 1], t) };
        }
        if (best) found.push({ ...best, hit: { kind: "edge", part: group.name, at: edge.at } });
      }
    }
    // The closest one that the model does not hide: an edge right behind another is as close on the screen.
    found.sort((a, b) => a.d - b.d);
    return found.find(({ point }) => {
      const [u, v] = this.project(point.toArray())!;
      ray.setFromCamera(new THREE.Vector2((u / box.width) * 2 - 1, 1 - (v / box.height) * 2), this.camera.lens);
      const [front] = ray.intersectObjects(bodies, false);
      return !front || front.distance >= point.clone().sub(ray.ray.origin).dot(ray.ray.direction) - 0.5;
    })?.hit;
  }

  /** Shades the picked faces and the one under the pointer, and draws the points to pick. */
  private mark() {
    dispose(this.marked);
    this.marked.clear();
    const add = (ref: FaceRef, color: string, opacity: number) => {
      const view = (this.base ?? this.shown).find((s) => s.view.id === ref.part)?.view;
      const corners = view?.mesh && faceAt(view.mesh, ref);
      if (!view || !corners) return;
      const mesh = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(corners), tint(color, opacity));
      mesh.position.set(...view.at);
      this.marked.add(mesh);
    };
    for (const ref of this.selected) add(ref, "#ffc66d", 0.55);
    if (this.hovered) add(this.hovered, "#6ea0ff", 0.35);
    const thick = (at: EdgeAt, color: string, linewidth: number) => {
      const view = (this.base ?? this.shown).find((s) => s.view.id === at.part)?.view;
      const edge = view?.mesh && edgesOf(view.mesh).find((e) => sameAt(e.at, at.at));
      if (!view || !edge) return;
      const geometry = new LineGeometry().setPositions(edge.points.flatMap((p) => p.toArray()));
      const material = new LineMaterial({ color, linewidth, depthTest: false, transparent: true });
      material.resolution.set(this.box.clientWidth, this.box.clientHeight);
      const line = new Line2(geometry, material);
      line.position.set(...view.at);
      line.renderOrder = 2.1;
      this.marked.add(line);
      // A thin line of a darker shade around it, so that it shows on a part of its own color.
      const rim = new Line2(geometry.clone(), new LineMaterial({ color: new THREE.Color(color).multiplyScalar(0.25), linewidth: linewidth + 2, depthTest: false, transparent: true }));
      rim.material.resolution.copy(material.resolution);
      rim.position.copy(line.position);
      rim.renderOrder = 2;
      this.marked.add(rim);
    };
    for (const p of this.points) {
      const dot = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...p.at)]),
        new THREE.PointsMaterial({ color: p.on ? "#ff9d00" : "#6ea0ff", size: (p.on ? 11 : 8) * devicePixelRatio, sizeAttenuation: false, depthTest: false }),
      );
      dot.renderOrder = 3;
      this.marked.add(dot);
    }
    for (const at of this.edgesPicked) thick(at, "#ff9d00", 4);
    if (this.edgeUnder) thick(this.edgeUnder, "#6ea0ff", 3);
    this.draw();
  }

  picking(picking: Picking | undefined) {
    this.onHit = picking?.onHit;
    this.onDouble = picking?.onDouble;
    dispose(this.fills);
    this.fills.clear();
    for (const r of picking?.regions ?? []) this.fills.add(region(r));
    this.base = picking?.base;
    dispose(this.under);
    this.under.clear();
    for (const s of this.base ?? []) this.under.add(model(s));
    this.selected = picking?.faces ?? [];
    this.edgesOn = !!picking?.edges;
    this.rounds = !!picking?.rounds;
    this.points = picking?.points ?? [];
    this.edgesPicked = picking?.picked ?? [];
    if (!this.edgesOn) this.edgeUnder = undefined;
    this.mark();
  }

  /** Only when something changed: a still view costs nothing. */
  private draw = () => {
    this.waiting ||= requestAnimationFrame(() => {
      this.waiting = 0;
      this.renderer.render(this.scene, this.camera.lens);
      if (this.bands) this.tilt.apply(this.renderer, this.bands);
      this.cube.draw(this.camera.turn);
      for (const f of this.listeners) f();
    });
  };

  /** Softens the top and bottom of the view, or not. */
  soften(bands: Bands | undefined) {
    this.bands = bands;
    this.draw();
  }

  /** How soft the view is at `y`, in pixels of the view. */
  softness(y: number) {
    return this.bands ? softness(this.bands, y, this.box.clientHeight) : 0;
  }

  /** Calls `f` each time the view is drawn, until the returned function is called. */
  drawn(f: () => void) {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }

  /** Pixels per mm, across the screen. */
  get scale() {
    return this.box.clientHeight / (2 * this.camera.span);
  }

  /** Where the pointer, in pixels of the view, meets the plane through `origin`. */
  onPlane([x, y]: [number, number], origin: [number, number, number], normal: [number, number, number]): [number, number, number] | undefined {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.box.clientWidth) * 2 - 1, 1 - (y / this.box.clientHeight) * 2), this.camera.lens);
    const n = new THREE.Vector3(...normal);
    const plane = new THREE.Plane(n, -n.dot(new THREE.Vector3(...origin)));
    // The ray of an orthographic view can start past the plane, so look both ways.
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Ray(ray.ray.origin, ray.ray.direction.clone().negate()).intersectPlane(plane, new THREE.Vector3());
    return hit ? (hit.toArray() as [number, number, number]) : undefined;
  }

  /** Looks square at a plane, `x` to the right. `half` is half of the height in view, in mm. */
  face(x: [number, number, number], y: [number, number, number], normal: [number, number, number], at: [number, number, number], half: number) {
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...normal)));
    this.camera.go({ turn, target: new THREE.Vector3(...at), span: half });
  }

  /** Where the view looks from now; calling the result goes back there. */
  remember() {
    const pose = this.camera.pose;
    return () => this.camera.go(pose);
  }

  pan(x: number, y: number) {
    this.camera.pan(x, y, this.box.clientHeight);
  }

  /** By a turn of the wheel at `x`, `y`, in pixels of the view. */
  wheel(delta: number, x: number, y: number) {
    this.camera.zoom(Math.exp(delta * 0.001), x - this.box.clientWidth / 2, this.box.clientHeight / 2 - y, this.box.clientHeight);
  }

  /** The floor grid gives way to the grid of the sketch. */
  grid(shown: boolean) {
    this.floor.visible = shown;
    this.draw();
  }

  /** Where a point shows, in pixels of the view. Nothing when it is behind the camera. */
  project(point: [number, number, number]): [number, number] | undefined {
    const camera = this.camera.lens;
    const p = new THREE.Vector3(...point).project(camera);
    if (p.z > 1 || p.z < -1) return undefined;
    return [((p.x + 1) / 2) * this.box.clientWidth, ((1 - p.y) / 2) * this.box.clientHeight];
  }

  /** Each pair of points is a line. */
  lines(points: [number, number, number][]) {
    this.marks.geometry.dispose();
    this.marks.geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
    this.draw();
  }

  /** Reference images, each by its four corners from the lower left. */
  images(list: { url: string; corners: [number, number, number][]; opacity: number; through: boolean; flipX: boolean; flipY: boolean }[]) {
    dispose(this.pictures);
    this.pictures.clear();
    for (const p of list) {
      let map = this.textures.get(p.url);
      if (!map) {
        map = new THREE.TextureLoader().load(p.url, () => this.draw());
        map.colorSpace = THREE.SRGBColorSpace;
        this.textures.set(p.url, map);
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(p.corners.map((c) => new THREE.Vector3(...c)));
      const [l, r, b, t] = [p.flipX ? 1 : 0, p.flipX ? 0 : 1, p.flipY ? 1 : 0, p.flipY ? 0 : 1];
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute([l, b, r, b, r, t, l, t], 2));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: p.opacity, side: THREE.DoubleSide, depthWrite: false, depthTest: !p.through }));
      mesh.renderOrder = p.through ? 0.5 : 0;
      this.pictures.add(mesh);
    }
    if (!this.framed && !this.shown.length && list.length) {
      this.framed = true;
      this.camera.go(this.camera.framing(this.pictures, facing(new THREE.Vector3(...VIEWS.front))), false);
    }
    this.draw();
  }

  drawings(sketches: Lines[]) {
    dispose(this.sketches);
    this.sketches.clear();
    for (const { points, on } of sketches) {
      const lines = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
      const material = new THREE.LineBasicMaterial({ color: on ? "#ffc66d" : "#7fd69d", depthTest: !on });
      this.sketches.add(new THREE.LineSegments(lines, material));
    }
    this.draw();
  }

  /** The three planes to pick from, or none. */
  planes(shown: boolean) {
    this.planesShown = shown;
    dispose(this.choices);
    this.choices.clear();
    if (shown) {
      const turns: [Plane, number, number][] = [["top", 0, 0], ["front", Math.PI / 2, 0], ["right", Math.PI / 2, Math.PI / 2]];
      for (const [plane, x, z] of turns) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: "#6ea0ff", transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
        face.rotation.set(x, 0, z, "ZXY");
        face.userData.plane = plane;
        this.choices.add(face);
      }
    }
    this.draw();
  }

  show(shown: Shown[]) {
    this.shown = shown;
    dispose(this.parts);
    this.parts.clear();
    for (const s of shown) this.parts.add(model(s, prefs.style));
    if (!this.framed && shown.length) {
      this.framed = true;
      this.camera.go(this.camera.framing(this.parts), false);
    }
    this.mark();
  }

  /** Draws the parts again, after the style changed. */
  restyle() {
    dispose(this.parts);
    this.parts.clear();
    for (const s of this.shown) this.parts.add(model(s, prefs.style));
    this.draw();
  }

  /** Draws again, after the projection changed. */
  refresh() {
    this.draw();
  }

  /** Back to z up, when that is asked for. */
  straighten() {
    if (prefs.orbit === "upright") this.camera.go({ turn: facing(this.camera.forward.negate()) });
  }

  rotate(x: number, y: number) {
    this.camera.rotate(x, y);
  }

  /** Plays a movement once, and stays on its last frame until something else is shown. */
  play({ seconds, frames }: Motion) {
    const start = performance.now();
    const step = (now: number) => {
      const done = Math.min(1, (now - start) / (seconds * 1000));
      this.pose(frames[Math.round(done * (frames.length - 1))]);
      this.playing = done < 1 ? requestAnimationFrame(step) : 0;
    };
    this.playing = requestAnimationFrame(step);
  }

  stop() {
    cancelAnimationFrame(this.playing);
    this.pose({});
  }

  private pose(frame: Motion["frames"][number]) {
    for (const g of this.parts.children) g.position.set(...(frame[g.name] ?? (g.userData.rest as [number, number, number])));
    this.draw();
  }

  /** Frames one part, seen as now. */
  zoomTo(part: string | string[]) {
    const ids = [part].flat();
    const groups = this.parts.children.filter((g) => ids.includes(g.name));
    if (!groups.length) return;
    // Framed together. They stay where they are in the scene.
    const all = new THREE.Group();
    all.children = groups;
    this.camera.go(this.camera.framing(all));
  }

  /** Looks straight at a flat face or a plane, from the side that `normal` points to. */
  normalTo(normal: Point) {
    this.camera.go({ turn: facing(new THREE.Vector3(...normal)) });
  }

  /** Looks from a standard side, at all of the parts. */
  look(side: Side) {
    this.camera.go(this.camera.framing(this.framable, facing(new THREE.Vector3(...VIEWS[side]))));
  }

  /** The standard side that the view looks from, or is on its way to, if it is one. */
  side(): Side | undefined {
    const { turn } = this.camera.pose;
    return (Object.keys(VIEWS) as Side[]).find((side) => turn.angleTo(facing(new THREE.Vector3(...VIEWS[side]))) < 0.01);
  }

  /** The parts, or with none yet, the reference images. */
  private get framable() {
    return this.parts.children.length || !this.pictures.children.length ? this.parts : this.pictures;
  }

  /** All of the parts, seen as now. */
  fit() {
    this.camera.go(this.camera.framing(this.framable));
  }

  close() {
    cancelAnimationFrame(this.waiting);
    cancelAnimationFrame(this.playing);
    this.resize.disconnect();
    this.camera.halt();
    this.cube.close();
    this.tilt.close();
    dispose(this.parts);
    dispose(this.sketches);
    dispose(this.pictures);
    for (const map of this.textures.values()) map.dispose();
    dispose(this.choices);
    dispose(this.fills);
    dispose(this.marked);
    dispose(this.under);
    this.marks.geometry.dispose();
    (this.marks.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

let painter: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: Camera } | undefined;

/** A picture of a project, for its card. One hidden view draws them all. */
export function picture(shown: Shown[]) {
  if (!shown.length) return "";
  if (!painter) {
    painter = { renderer: new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene: stage(), camera: new Camera(() => {}) };
    painter.renderer.setSize(640, 400);
    painter.camera.aspect = 1.6;
  }
  const { renderer, scene, camera } = painter;
  const parts = new THREE.Group();
  for (const s of shown) parts.add(model(s));
  scene.add(parts);
  // Always from the same side, whatever the views are set to.
  camera.go(camera.framing(parts, facing(new THREE.Vector3(...VIEWS.isometric))), false);
  renderer.render(scene, camera.lens);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(parts);
  dispose(parts);
  return url;
}
