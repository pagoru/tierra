/** The 3D view. It only draws the meshes that the CAD core sends: no geometry is worked out here. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Document, FaceRef, Mesh, Plane, Point, View, Motion } from "./api";

/** What is under the pointer. */
export type Hit =
  | { kind: "plane"; plane: Plane }
  | { kind: "region"; key: string }
  | { kind: "face"; ref: FaceRef }
  | { kind: "part"; part: string };
/** A closed region of a sketch: its outline, then its holes. */
export type Region = { key: string; loops: Point[][]; on: boolean };
/** What can be pointed at, and what happens then. */
export type Picking = {
  planes: boolean;
  regions: Region[];
  faces: FaceRef[];
  /** Point at these parts, not at the ones shown: a preview changes what is shown. */
  base?: Shown[];
  onHit: (hit: Hit | undefined) => void;
  onDouble?: (hit: Hit) => void;
  label: (hit: Hit) => string;
};

/** The curves of a sketch: each pair of points is a line. */
export type Lines = { points: [number, number, number][]; on: boolean };

/** `ghost`: only its edges, dashed, for a part that is not in what is shown. */
export type Shown = { view: View; color: string; on?: boolean; ghost?: boolean };
export type Side = "iso" | "top" | "front" | "right";

const DIRECTIONS: Record<Side, [number, number, number]> = {
  iso: [-1, -1.4, 0.9],
  // Not straight down: the camera's up is z.
  top: [0, -0.0001, 1],
  front: [0, -1, 0],
  right: [1, 0, 0],
};

export const shownOf = (document: Document, views: View[], hidden?: Set<string>, picked?: string): Shown[] =>
  views.flatMap((view) => {
    const part = document.parts.find((p) => p.id === view.id);
    return part && view.mesh && !hidden?.has(view.id) ? [{ view, color: part.color, on: view.id === picked }] : [];
  });

function model({ view, color, on, ghost }: Shown) {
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
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, emissive: on ? "#1c6238" : "#000000", polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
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
  group.add(body, new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: on ? "#a8f0c0" : "#101114" })));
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
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20000);
  camera.up.set(0, 0, 1);
  return { scene, camera };
}

/** The triangles of the flat face that `ref` names. */
function faceAt(mesh: Mesh, ref: FaceRef) {
  const corner = (i: number) => new THREE.Vector3().fromArray(mesh.points, mesh.triangles[i] * 3);
  const at = new THREE.Vector3(...ref.at), normal = new THREE.Vector3(...ref.normal);
  let best: { d: number; corners: THREE.Vector3[] } | undefined;
  for (const f of mesh.faces) {
    if (!f.flat || normal.dot(new THREE.Vector3(...f.normal)) < 0.999999 || Math.abs(f.offset - ref.offset) > 1e-3) continue;
    const corners = Array.from({ length: f.count * 3 }, (_, i) => corner(f.first * 3 + i));
    let d = Infinity;
    for (let i = 0; i < corners.length; i += 3) {
      d = Math.min(d, new THREE.Triangle(corners[i], corners[i + 1], corners[i + 2]).closestPointToPoint(at, new THREE.Vector3()).distanceTo(at));
    }
    if (!best || d < best.d) best = { d, corners };
  }
  return best?.corners;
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

/** Points the camera at all of `parts`. */
function frame(camera: THREE.PerspectiveCamera, parts: THREE.Object3D, side: Side, target: THREE.Vector3) {
  const box = new THREE.Box3().setFromObject(parts);
  if (box.isEmpty()) box.set(new THREE.Vector3(-50, -50, 0), new THREE.Vector3(50, 50, 20));
  const ball = box.getBoundingSphere(new THREE.Sphere());
  const narrow = Math.min(1, camera.aspect);
  const distance = (ball.radius * 1.1) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / narrow;
  target.copy(ball.center);
  camera.position.copy(ball.center).addScaledVector(new THREE.Vector3(...DIRECTIONS[side]).normalize(), distance);
  camera.near = distance / 100;
  camera.far = distance * 20;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

export class Viewport {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private stage = stage();
  private parts = new THREE.Group();
  private controls: OrbitControls;
  private waiting = 0;
  private framed = false;
  private playing = 0;
  /** Lines that script views draw, such as sizes. */
  private marks = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#ffc66d", depthTest: false }));
  private listeners = new Set<() => void>();
  private sketches = new THREE.Group();
  private choices = new THREE.Group();
  private fills = new THREE.Group();
  private marked = new THREE.Group();
  /** Not drawn: what is pointed at while the parts shown are a preview. */
  private under = new THREE.Group();
  private shown: Shown[] = [];
  private base?: Shown[];
  private selected: FaceRef[] = [];
  private hovered?: FaceRef;
  private planesShown = false;
  onHit?: (hit: Hit | undefined) => void;
  onDouble?: (hit: Hit) => void;
  onHover?: (hit: Hit | undefined, at: [number, number]) => void;
  private resize: ResizeObserver;

  constructor(private box: HTMLElement, onPick: (part: string | undefined) => void) {
    const canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    box.append(canvas);
    const { scene, camera } = this.stage;
    // Half see-through gray, so that it reads on a dark view and on a light one.
    const grid = new THREE.GridHelper(400, 40, "#808691", "#808691");
    Object.assign(grid.material, { transparent: true, opacity: 0.25 });
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.02;
    this.marks.renderOrder = 1;
    this.marks.frustumCulled = false;
    scene.add(grid, this.parts, this.marks, this.sketches, this.choices, this.fills, this.marked);
    this.controls = new OrbitControls(camera, canvas);
    this.controls.addEventListener("change", this.draw);
    // Before there is a part to frame: at the origin the camera would see nothing.
    frame(camera, this.parts, "iso", this.controls.target);
    this.controls.update();
    this.resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      this.renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      this.draw();
    });
    this.resize.observe(box);
    // A click picks; a drag turns the view.
    let down = [0, 0];
    canvas.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
    canvas.addEventListener("click", (e) => {
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
      const hit = this.at(e);
      if (this.onHit) return this.onHit(hit);
      onPick(hit?.kind === "face" ? hit.ref.part : hit?.kind === "part" ? hit.part : undefined);
    });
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
    ray.setFromCamera(new THREE.Vector2(((e.clientX - at.left) / at.width) * 2 - 1, 1 - ((e.clientY - at.top) / at.height) * 2), this.stage.camera);
    this.under.updateMatrixWorld();
    const groups = this.base ? this.under : this.parts;
    const bodies = groups.children.map((g) => g.children[0]).filter((o) => o instanceof THREE.Mesh);
    const [body] = ray.intersectObjects(bodies, false);
    const [plane] = this.planesShown ? ray.intersectObjects(this.choices.children, false) : [];
    const [fill] = ray.intersectObjects(this.fills.children, false);
    const near = Math.min(body?.distance ?? Infinity, plane?.distance ?? Infinity);
    // A region lies on its face, so it wins a tie.
    if (fill && fill.distance <= near + 0.1) return { kind: "region", key: fill.object.userData.region };
    if (plane && plane.distance === near) return { kind: "plane", plane: plane.object.userData.plane };
    if (!body) return undefined;
    const part: string = body.object.userData.part;
    const mesh = (this.base ?? this.shown).find((s) => s.view.id === part)?.view.mesh;
    const face = mesh?.faces.find((f) => body.faceIndex! >= f.first && body.faceIndex! < f.first + f.count);
    if (!face?.flat) return { kind: "part", part };
    const local = body.point.clone().sub(body.object.parent!.position);
    const point = local.toArray().map((v) => Math.round(v * 1e4) / 1e4) as Point;
    return { kind: "face", ref: { part, normal: face.normal, offset: face.offset, at: point } };
  }

  /** Shades the picked faces and the one under the pointer. */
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
    this.mark();
  }

  /** Only when something changed: a still view costs nothing. */
  private draw = () => {
    this.waiting ||= requestAnimationFrame(() => {
      this.waiting = 0;
      this.renderer.render(this.stage.scene, this.stage.camera);
      for (const f of this.listeners) f();
    });
  };

  /** Calls `f` each time the view is drawn, until the returned function is called. */
  drawn(f: () => void) {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }

  /** Where a point shows, in pixels of the view. Nothing when it is behind the camera. */
  project(point: [number, number, number]): [number, number] | undefined {
    const { camera } = this.stage;
    camera.updateMatrixWorld();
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
    for (const s of shown) this.parts.add(model(s));
    if (!this.framed && shown.length) {
      this.framed = true;
      this.look("iso");
    }
    this.mark();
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

  look(side: Side) {
    const { clientWidth: w, clientHeight: h } = this.box;
    if (w && h) this.stage.camera.aspect = w / h;
    frame(this.stage.camera, this.parts, side, this.controls.target);
    this.controls.update();
    this.draw();
  }

  close() {
    cancelAnimationFrame(this.waiting);
    cancelAnimationFrame(this.playing);
    this.resize.disconnect();
    this.controls.dispose();
    dispose(this.parts);
    dispose(this.sketches);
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

let camera: { renderer: THREE.WebGLRenderer; stage: ReturnType<typeof stage> } | undefined;

/** A picture of a project, for its card. One hidden view draws them all. */
export function picture(shown: Shown[]) {
  if (!shown.length) return "";
  if (!camera) {
    camera = { renderer: new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), stage: stage() };
    camera.renderer.setSize(640, 400);
    camera.stage.camera.aspect = 1.6;
  }
  const parts = new THREE.Group();
  for (const s of shown) parts.add(model(s));
  camera.stage.scene.add(parts);
  frame(camera.stage.camera, parts, "iso", new THREE.Vector3());
  camera.renderer.render(camera.stage.scene, camera.stage.camera);
  const url = camera.renderer.domElement.toDataURL("image/png");
  camera.stage.scene.remove(parts);
  dispose(parts);
  return url;
}
