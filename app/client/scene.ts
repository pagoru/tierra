/** The 3D view. It only draws the meshes that the CAD core sends: no geometry is worked out here. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Document, Plane, View, Motion } from "./api";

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
  onDraw?: () => void;
  private sketches = new THREE.Group();
  private choices = new THREE.Group();
  private onPlane?: (plane: Plane) => void;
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
    scene.add(grid, this.parts, this.marks, this.sketches, this.choices);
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
      const at = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - at.left) / at.width) * 2 - 1, 1 - ((e.clientY - at.top) / at.height) * 2), camera);
      if (this.onPlane) {
        const plane = ray.intersectObjects(this.choices.children, false)[0]?.object.userData.plane as Plane | undefined;
        if (plane) this.onPlane(plane);
        return;
      }
      const bodies = this.parts.children.map((g) => g.children[0]);
      onPick(ray.intersectObjects(bodies, false)[0]?.object.userData.part);
    });
  }

  /** Only when something changed: a still view costs nothing. */
  private draw = () => {
    this.waiting ||= requestAnimationFrame(() => {
      this.waiting = 0;
      this.renderer.render(this.stage.scene, this.stage.camera);
      this.onDraw?.();
    });
  };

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
  planes(onPlane: ((plane: Plane) => void) | undefined) {
    this.onPlane = onPlane;
    dispose(this.choices);
    this.choices.clear();
    if (onPlane) {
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
    dispose(this.parts);
    this.parts.clear();
    for (const s of shown) this.parts.add(model(s));
    if (!this.framed && shown.length) {
      this.framed = true;
      this.look("iso");
    }
    this.draw();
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
