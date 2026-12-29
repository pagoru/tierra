/** The print on the bed: the moves already made in color, the rest faint, and the nozzle where it is. */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Status, Toolpath } from "./api";

/** The MINI+'s bed, in mm. */
const BED = 180;

/** How many moves end at or before this byte of the file. */
export function made(at: number[], position: number) {
  let [low, high] = [0, at.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (at[middle] <= position) low = middle + 1;
    else high = middle;
  }
  return low;
}

type Scene = { draw: () => void; show: (path?: Toolpath) => void; move: (status?: Status) => void; close: () => void };

function build(box: HTMLDivElement, small: boolean): Scene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  box.append(renderer.domElement);
  const color = (name: string) => new THREE.Color(getComputedStyle(box).getPropertyValue(name).trim().slice(0, 7));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 3000);
  camera.up.set(0, 0, 1);
  camera.position.set(BED / 2 - 170, BED / 2 - 260, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(BED / 2, BED / 2, 10);
  controls.enabled = !small;

  const grid = new THREE.GridHelper(BED, 6, color("--axis"), color("--axis"));
  grid.rotation.x = Math.PI / 2;
  grid.position.set(BED / 2, BED / 2, 0);
  scene.add(grid);
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(4, 9, 16), new THREE.MeshBasicMaterial({ color: color("--strong") }));
  nozzle.rotation.x = -Math.PI / 2;
  nozzle.visible = false;
  scene.add(nozzle);

  const solid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true }));
  const ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: color("--text"), transparent: true, opacity: 0.08, depthWrite: false }));
  solid.frustumCulled = ghost.frustumCulled = false;
  scene.add(solid, ghost);

  let ends: number[] = [];
  let status: Status | undefined;
  let moving = 0;
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener("change", draw);
  const size = () => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  };
  const observer = new ResizeObserver(size);
  observer.observe(box);

  /** Glides to where the printer was last seen. */
  const glide = (to: THREE.Vector3) => {
    cancelAnimationFrame(moving);
    const from = nozzle.position.clone();
    const start = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, (now - start) / 500);
      nozzle.position.lerpVectors(from, to, part);
      draw();
      if (part < 1) moving = requestAnimationFrame(step);
    };
    moving = requestAnimationFrame(step);
  };

  const progress = () => {
    const count = !status ? 0 : status.state === "finished" ? ends.length : status.state === "ready" ? 0 : made(ends, status.filePosition);
    solid.geometry.setDrawRange(0, count * 2);
  };

  return {
    draw,
    show(path) {
      ends = path?.at ?? [];
      const points = new THREE.Float32BufferAttribute(path?.moves ?? [], 3);
      // Every other layer a little darker, so that the layers can be told apart.
      const shades = new Float32Array(points.count * 3);
      const tones = [new THREE.Color("#e8a21c"), new THREE.Color("#b97f12")];
      const layer = new Map((path?.layers ?? []).map((z, i) => [z.toFixed(3), i]));
      for (let i = 0; i < points.count; i++) tones[(layer.get(points.getZ(i).toFixed(3)) ?? 0) % 2].toArray(shades, i * 3);
      solid.geometry.dispose();
      ghost.geometry.dispose();
      solid.geometry = new THREE.BufferGeometry().setAttribute("position", points).setAttribute("color", new THREE.BufferAttribute(shades, 3));
      ghost.geometry = new THREE.BufferGeometry().setAttribute("position", points);
      progress();
      draw();
    },
    move(next) {
      status = next;
      progress();
      const busy = next && ["heating", "printing", "paused"].includes(next.state);
      if (busy) {
        const to = new THREE.Vector3(next.position[0], next.position[1], next.position[2] + 4.5);
        if (!nozzle.visible) nozzle.position.copy(to);
        nozzle.visible = true;
        glide(to);
      } else nozzle.visible = false;
      draw();
    },
    close() {
      cancelAnimationFrame(moving);
      observer.disconnect();
      controls.dispose();
      solid.geometry.dispose();
      ghost.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

export function Print3D({ path, status, small = false, note }: { path?: Toolpath; status?: Status; small?: boolean; note?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene>(undefined);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    try {
      scene.current = build(box.current!, small);
    } catch (e) {
      setFailed(`The 3D view could not start: ${e instanceof Error ? e.message : e}`);
    }
    return () => (scene.current?.close(), (scene.current = undefined));
  }, [small]);
  useEffect(() => scene.current?.show(path), [path, small]);
  useEffect(() => scene.current?.move(status), [status, path, small]);
  const layer = path && status ? path.layers.filter((z) => z <= status.position[2] + 0.001).length : 0;
  const text = failed || note || (!path ? "Nothing printing." : status?.state === "finished" ? `${path.layers.length} layers` : `Layer ${layer} of ${path.layers.length} · Z ${status?.position[2].toFixed(1)} mm`);
  return (
    <div className="stage card">
      <div className="canvas" ref={box} />
      {!small && <span className="caption">{text}</span>}
      {!small && !!path && <span className="caption end">Drag to rotate</span>}
    </div>
  );
}
