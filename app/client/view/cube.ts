/** The view cube: see-through soft white with wire lines. A click looks from that side, a drag turns the view. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { facing, VIEWS } from "./camera";

const SIZE = 120;
/** Where a face ends and its edges and corners begin, from the middle of a cube that is 2 wide. */
const CUT = 0.68;

const vertex = "varying vec3 p;varying vec3 n;void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
const fragment = `uniform vec3 hover;uniform float back;uniform vec3 accent;varying vec3 p;varying vec3 n;
float line(float v){float d=abs(abs(v)-${CUT});return 1.-smoothstep(0.,max(fwidth(v)*1.5,1e-4),d);}
void main(){
  vec3 r=sign(p)*step(vec3(${CUT}),abs(p));float on=1.-step(.1,distance(r,hover));
  vec3 facing=normalize(n)*(back>.5?-1.:1.);float lit=clamp(dot(facing,normalize(vec3(-.25,.45,.86))),0.,1.);
  float l=max(line(p.x),max(line(p.y),line(p.z)));float rim=pow(1.-abs(facing.z),3.);
  vec3 c=mix(vec3(.62,.66,.70),vec3(.98,.99,1.),pow(lit,1.3));
  c=mix(c,vec3(1.),max(l,rim));float a=max(.72,max(l*.95,rim*.9));
  if(back>.5){c=vec3(1.);a=l*.45;}else{c=mix(c,accent,on);a=mix(a,.95,on);}
  gl_FragColor=vec4(c,a);}`;

function label(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const draw = canvas.getContext("2d")!;
  draw.font = "500 60px Inter, system-ui, sans-serif";
  draw.fillStyle = "#232b31";
  draw.textAlign = "center";
  draw.textBaseline = "middle";
  draw.fillText(text, 128, 130, 240);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export class Cube {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1.85, 1.85, 1.85, -1.85, 0.1, 20);
  private hover = { value: new THREE.Vector3(9, 9, 9) };
  private body: THREE.Mesh;
  private turn = new THREE.Quaternion();

  constructor(box: HTMLElement, look: (turn: THREE.Quaternion) => void, rotate: (x: number, y: number) => void) {
    this.renderer.setPixelRatio(Math.max(2, window.devicePixelRatio));
    this.renderer.setSize(SIZE, SIZE);
    const canvas = this.renderer.domElement;
    canvas.title = "View cube";
    box.append(canvas);

    const geometry = new RoundedBoxGeometry(2, 2, 2, 10, 0.3);
    const accent = { value: new THREE.Vector3(0.3, 0.78, 0.5) };
    const material = (side: THREE.Side, back: number) =>
      new THREE.ShaderMaterial({ side, transparent: true, depthWrite: false, vertexShader: vertex, fragmentShader: fragment, uniforms: { hover: this.hover, accent, back: { value: back } } });
    this.body = new THREE.Mesh(geometry, material(THREE.FrontSide, 0));
    this.body.renderOrder = 1;
    this.scene.add(new THREE.Mesh(geometry, material(THREE.BackSide, 1)), this.body);
    for (const name of ["front", "back", "left", "right", "top", "bottom"] as const) {
      const from = new THREE.Vector3(...VIEWS[name]);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: label(name.toUpperCase()), transparent: true, depthWrite: false }));
      face.position.copy(from).multiplyScalar(1.004);
      face.quaternion.copy(facing(from));
      face.renderOrder = 2;
      this.scene.add(face);
    }

    /** The face, edge or corner under the pointer, as a direction from the middle. */
    const under = (e: MouseEvent) => {
      const at = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - at.left) / at.width) * 2 - 1, 1 - ((e.clientY - at.top) / at.height) * 2), this.camera);
      const point = ray.intersectObject(this.body)[0]?.point;
      return point && new THREE.Vector3(...point.toArray().map((c) => (Math.abs(c) > CUT ? Math.sign(c) : 0)));
    };
    const light = (at: THREE.Vector3 | undefined) => {
      this.hover.value.copy(at ?? new THREE.Vector3(9, 9, 9));
      canvas.style.cursor = at ? "pointer" : "";
      this.draw(this.turn);
    };
    let drag: { x: number; y: number; moved: boolean } | undefined;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 1) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: false };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return light(under(e));
      const [x, y] = [e.clientX - drag.x, e.clientY - drag.y];
      if (!drag.moved && Math.hypot(x, y) < 4) return;
      drag = { x: e.clientX, y: e.clientY, moved: true };
      rotate(x * 0.012, y * 0.012);
    });
    canvas.addEventListener("pointerup", (e) => {
      const was = drag;
      drag = undefined;
      const at = under(e);
      if (was && !was.moved && at) look(facing(at));
    });
    canvas.addEventListener("pointerleave", () => light(undefined));
  }

  draw(turn: THREE.Quaternion) {
    this.turn = turn;
    this.camera.quaternion.copy(turn);
    this.camera.position.set(0, 0, 6).applyQuaternion(turn);
    this.renderer.render(this.scene, this.camera);
  }

  close() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
