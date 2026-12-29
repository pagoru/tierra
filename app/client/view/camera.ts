/** Where the view looks from: screen-space orbit, pan, zoom, and the two projections. z is up. */
import * as THREE from "three";

export const VIEWS = {
  front: [0, -1, 0],
  back: [0, 1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  isometric: [-1, -1, 1],
  dimetric: [-0.5, -1, 0.5],
  trimetric: [-0.6, -1, 0.8],
} satisfies Record<string, [number, number, number]>;
export type Side = keyof typeof VIEWS;

export type Projection = "orthographic" | "perspective";
export type Style = "edges" | "shaded" | "hidden" | "translucent";
export type Orbit = "screen" | "upright";

/** Kept while the app is open, and shared by every view. */
export const prefs: { projection: Projection; style: Style; orbit: Orbit; dimensions: boolean } = { projection: "orthographic", style: "edges", orbit: "screen", dimensions: true };

const FOV = 30;
const Z = new THREE.Vector3(0, 0, 1);

/** The orientation of a camera that looks from `from` towards the middle. */
export function facing(from: THREE.Vector3) {
  const up = Math.abs(from.clone().normalize().z) > 0.99 ? new THREE.Vector3(0, Math.sign(from.z), 0) : Z;
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, new THREE.Vector3(), up));
}

type Pose = { turn: THREE.Quaternion; target: THREE.Vector3; span: number };

export class Camera {
  turn = facing(new THREE.Vector3(...VIEWS.isometric));
  target = new THREE.Vector3();
  /** Half of the height in view, in mm. */
  span = 70;
  aspect = 1;
  private ortho = new THREE.OrthographicCamera();
  private perspective = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40000);
  private moving = 0;
  private heading?: Pose;

  constructor(private changed: () => void) {}

  get forward() {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.turn);
  }
  get right() {
    return new THREE.Vector3(1, 0, 0).applyQuaternion(this.turn);
  }
  get up() {
    return new THREE.Vector3(0, 1, 0).applyQuaternion(this.turn);
  }

  /** The three.js camera of the chosen projection, put where this one is. */
  get lens(): THREE.OrthographicCamera | THREE.PerspectiveCamera {
    const distance = this.span / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const lens = prefs.projection === "perspective" ? this.perspective : this.ortho;
    if (lens instanceof THREE.PerspectiveCamera) lens.aspect = this.aspect;
    else Object.assign(lens, { left: -this.span * this.aspect, right: this.span * this.aspect, top: this.span, bottom: -this.span, near: -20000, far: 40000 });
    lens.quaternion.copy(this.turn);
    lens.position.copy(this.target).addScaledVector(this.forward, -distance);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    return lens;
  }

  /** Turns around `pivot`, by angles around the screen's own axes, or around z when upright. */
  rotate(x: number, y: number, pivot = this.target.clone()) {
    this.halt();
    const yaw = new THREE.Quaternion().setFromAxisAngle(prefs.orbit === "screen" ? this.up : Z, -x);
    const turn = yaw.multiply(new THREE.Quaternion().setFromAxisAngle(this.right, -y));
    this.turn.premultiply(turn).normalize();
    this.target.sub(pivot).applyQuaternion(turn).add(pivot);
    this.changed();
  }

  /** By pixels of a view `height` pixels high. */
  pan(x: number, y: number, height: number) {
    this.halt();
    const mm = (2 * this.span) / height;
    this.target.addScaledVector(this.right, -x * mm).addScaledVector(this.up, y * mm);
    this.changed();
  }

  /** Keeps what is at `x`, `y` (pixels from the middle of the view, y up) where it is. */
  zoom(factor: number, x: number, y: number, height: number) {
    this.halt();
    const mm = (2 * this.span) / height;
    const next = THREE.MathUtils.clamp(this.span * factor, 0.05, 5000);
    const keep = 1 - next / this.span;
    this.target.addScaledVector(this.right, x * mm * keep).addScaledVector(this.up, y * mm * keep);
    this.span = next;
    this.changed();
  }

  /** The pose that shows all of `parts`, seen as `turn` says. */
  framing(parts: THREE.Object3D, turn = this.pose.turn): Pose {
    const box = new THREE.Box3().setFromObject(parts);
    if (box.isEmpty()) box.set(new THREE.Vector3(-50, -50, 0), new THREE.Vector3(50, 50, 20));
    const ball = box.getBoundingSphere(new THREE.Sphere());
    return { turn: turn.clone(), target: ball.center, span: (ball.radius * 1.1) / Math.min(1, this.aspect) };
  }

  /** Where the view is, or where it is on its way to. */
  get pose(): Pose {
    const at = this.heading ?? this;
    return { turn: at.turn.clone(), target: at.target.clone(), span: at.span };
  }

  /** Goes there, smoothly when asked to. */
  go(to: Partial<Pose>, smooth = true) {
    this.halt();
    const from = { turn: this.turn.clone(), target: this.target.clone(), span: this.span };
    const end = { ...from, ...to };
    this.heading = end;
    const start = performance.now();
    const step = () => {
      const k = smooth ? Math.min(1, (performance.now() - start) / 250) : 1;
      this.turn.slerpQuaternions(from.turn, end.turn, k);
      this.target.lerpVectors(from.target, end.target, k);
      this.span = from.span + (end.span - from.span) * k;
      this.changed();
      if (k < 1) this.moving = requestAnimationFrame(step);
      else this.heading = undefined;
    };
    step();
  }

  halt() {
    this.heading = undefined;
    cancelAnimationFrame(this.moving);
  }
}
