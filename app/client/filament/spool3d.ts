/** Spools drawn with three.js: as pictures for lists, and turning on a canvas. */
import * as THREE from "three";
import type { Spool } from "../api";

/** Flange radius and width in mm, about, by grams of filament. */
const DIMENSIONS: Record<number, [number, number]> = { 250: [55, 42], 500: [78, 52], 1000: [100, 66], 2000: [115, 100], 3000: [135, 110] };
const dimensions = (s: Spool) => DIMENSIONS[s.net] ?? DIMENSIONS[1000];

let shared: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | undefined;
function studio() {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x40444c, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-200, 300, 250);
  scene.add(sun);
  return (shared = { renderer, scene, camera: new THREE.PerspectiveCamera(28, 1, 1, 3000) });
}

const paint = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });

function flange(radius: number, hub: number, cardboard: boolean, z: number) {
  const shape = new THREE.Shape().absarc(0, 0, radius, 0, Math.PI * 2);
  shape.holes.push(new THREE.Path().absarc(0, 0, 26, 0, Math.PI * 2, true));
  for (let i = 0; i < 3; i++) {
    const from = (i * 2 * Math.PI) / 3 + 0.3, to = from + (2 * Math.PI) / 3 - 0.6;
    const hole = new THREE.Path().absarc(0, 0, radius * 0.8, from, to, false).absarc(0, 0, hub * 0.85, to, from, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const depth = cardboard ? 3.5 : 5;
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 64 }),
    cardboard ? paint("#b89a76", 1) : paint("#3a3d44", 0.9),
  );
  mesh.position.z = z - depth / 2;
  return mesh;
}

function build(s: Spool, share: number) {
  const group = new THREE.Group();
  const [radius, width] = dimensions(s);
  const core = radius * 0.45;
  const tube = (r: number, long: number, material: THREE.Material, open = true) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 96, 1, open), material);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  };
  group.add(tube(core, width, s.cardboard ? paint("#a67b4d", 0.95) : paint("#1f2126")));
  group.add(tube(26, width, paint(s.cardboard ? "#8d6740" : "#17181c")));
  if (share > 0) {
    // The same length of filament fills the same area of the side.
    const full = radius * 0.93;
    group.add(tube(Math.sqrt(core * core + share * (full * full - core * core)), width - 5, paint(s.color, 0.38), false));
  }
  group.add(flange(radius, core, s.cardboard, -width / 2), flange(radius, core, s.cardboard, width / 2));
  return group;
}

function dispose(group: THREE.Object3D) {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
}

function render(group: THREE.Group, pixels: number, fov: number, from: [number, number]) {
  const { renderer, scene, camera } = studio();
  renderer.setSize(pixels, pixels, false);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.set(0, from[0], from[1]);
  camera.lookAt(0, 0, 0);
  scene.add(group);
  renderer.render(scene, camera);
  scene.remove(group);
  return renderer.domElement;
}

const share = (left: number, s: Spool) => Math.min(1, left / s.net);
const pictures = new Map<string, string>();

/** A picture of the spool. On a shelf, every size stands on the same line. */
export function picture(s: Spool, left: number, yaw: number, shelf = false) {
  const key = [s.color, s.net, s.cardboard, Math.round(left), yaw, shelf].join();
  let url = pictures.get(key);
  if (!url) {
    const group = build(s, share(left, s));
    group.rotation.y = yaw;
    if (shelf) group.position.y = dimensions(s)[0] - 108;
    // The same camera for every size, so that 2 kg looks bigger.
    url = render(group, 440, shelf ? 22 : 28, [shelf ? 150 : 190, 700]).toDataURL();
    dispose(group);
    if (pictures.size > 300) pictures.clear();
    pictures.set(key, url);
  }
  return url;
}

/** Draws the spool turned about its axle by `angle`. */
export function turned(canvas: HTMLCanvasElement, s: Spool, left: number, angle: number) {
  const group = new THREE.Group();
  const spool = build(s, share(left, s));
  spool.rotation.z = angle;
  group.add(spool);
  group.rotation.y = 0.5;
  const drawn = render(group, canvas.width, 28, [150, 620]);
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(drawn, 0, 0, canvas.width, canvas.height);
  dispose(group);
}
