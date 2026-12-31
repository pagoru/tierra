/** Reference images lying on a plane or a face, to trace over. */
import { useEffect, useReducer, useRef, useState, type PointerEvent as Pointer } from "react";
import type { Picture, View } from "../api";
import { menuFor, type Item } from "../ContextMenu";
import { icons } from "../icons";
import { inSpace } from "../sketch/model";
import type { Viewport } from "../scene";
import { useUnits } from "../units";
import { Length, Field } from "../ui";
import { sketchSpace } from "./pick";

export const planeName = (p: Picture) => (p.on ? "Face of a part" : p.plane[0].toUpperCase() + p.plane.slice(1));
const space = (p: Picture, views: View[]) => sketchSpace({ ...p, points: [], entities: [], constraints: [], dimensions: [] }, views);

/** A point of the picture, from its middle in mm, to the plane. */
const turned = (p: Picture, [u, v]: [number, number]): [number, number] => {
  const a = (p.angle * Math.PI) / 180;
  return [p.x + u * Math.cos(a) - v * Math.sin(a), p.y + u * Math.sin(a) + v * Math.cos(a)];
};
export function corners(p: Picture, views: View[]) {
  const s = space(p, views);
  const h = p.w / p.ratio;
  const n = [s.x[1] * s.y[2] - s.x[2] * s.y[1], s.x[2] * s.y[0] - s.x[0] * s.y[2], s.x[0] * s.y[1] - s.x[1] * s.y[0]];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) =>
    inSpace(s, turned(p, [(i * p.w) / 2, (j * h) / 2])).map((v, k) => v + n[k] * p.offset) as [number, number, number]);
}

/** A picture that was chosen, dropped or pasted. */
export type Opened = { url: string; ratio: number; name: string };

export function measured(url: string, name: string): Promise<Opened> {
  return new Promise((done, fail) => {
    const img = new Image();
    const no = () => fail(new Error("The image could not be read, or it has no size"));
    img.onerror = no;
    img.onload = () => (img.width && img.height ? done({ url, name, ratio: img.width / img.height }) : no());
    img.src = url;
  });
}

export function read(file: File): Promise<Opened> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onerror = () => fail(new Error("The image could not be read"));
    reader.onload = () => done(measured(reader.result as string, file.name.replace(/\.\w+$/, "")));
    reader.readAsDataURL(file);
  });
}

type OverProps = {
  viewport: Viewport; picture: Picture; views: View[];
  set: (change: Partial<Picture>, save?: boolean) => void;
  /** The two points of a calibration, on the plane. */
  marks?: [number, number][];
  onMark?: (at: [number, number]) => void;
};

/** The outline of the picked picture: drag it, pull a corner, or click two points to calibrate. */
export function PictureHandles({ viewport, picture: p, views, set, marks, onMark }: OverProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => viewport.drawn(redraw), [viewport]);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ from: [number, number]; start: Picture; size: boolean; last?: Partial<Picture> }>(undefined);
  /** A drag with another button turns or moves the view, as beside the image. */
  const turning = useRef<{ at: [number, number]; pan: boolean }>(undefined);
  const s = space(p, views);
  const n: [number, number, number] = [s.x[1] * s.y[2] - s.x[2] * s.y[1], s.x[2] * s.y[0] - s.x[0] * s.y[2], s.x[0] * s.y[1] - s.x[1] * s.y[0]];
  const origin = s.o.map((v, k) => v + n[k] * p.offset) as [number, number, number];
  /** The pointer in mm on the plane. */
  const at = (e: { clientX: number; clientY: number }): [number, number] | undefined => {
    const box = svg.current!.getBoundingClientRect();
    const hit = viewport.onPlane([e.clientX - box.left, e.clientY - box.top], origin, n);
    if (!hit) return;
    const d = hit.map((v, k) => v - origin[k]);
    return [d[0] * s.x[0] + d[1] * s.x[1] + d[2] * s.x[2], d[0] * s.y[0] + d[1] * s.y[1] + d[2] * s.y[2]];
  };
  const shown = corners(p, views).map((c) => viewport.project(c));
  if (shown.some((c) => !c)) return null;
  const points = shown.map((c) => c!.join(",")).join(" ");
  const on = (m: [number, number]) => viewport.project(inSpace(s, m).map((v, k) => v + n[k] * p.offset) as [number, number, number]);
  const down = (size: boolean) => (e: Pointer) => {
    if (e.button) {
      (e.target as Element).setPointerCapture(e.pointerId);
      turning.current = { at: [e.clientX, e.clientY], pan: e.button === 1 || e.ctrlKey };
      return;
    }
    const from = at(e);
    e.stopPropagation();
    // A point of a calibration is a click.
    if (!from || onMark || p.locked) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { from, start: p, size };
  };
  const up = () => {
    const last = drag.current?.last;
    drag.current = turning.current = undefined;
    if (last) set(last);
  };
  const move = (e: Pointer) => {
    const turn = turning.current;
    if (turn) {
      const [x, y] = [e.clientX - turn.at[0], e.clientY - turn.at[1]];
      turn.at = [e.clientX, e.clientY];
      if (turn.pan) viewport.pan(x, y);
      else viewport.rotate(x * 0.008, y * 0.008);
      return;
    }
    const d = drag.current, to = d && at(e);
    if (!d || !to) return;
    const r = (v: number) => Math.round(v * 10) / 10;
    if (d.size) {
      const far = (q: [number, number]) => Math.hypot(q[0] - d.start.x, q[1] - d.start.y);
      d.last = { w: Math.max(5, r((d.start.w * far(to)) / far(d.from))) };
    } else d.last = { x: r(d.start.x + to[0] - d.from[0]), y: r(d.start.y + to[1] - d.from[1]) };
    set(d.last, false);
  };
  return (
    <svg
      ref={svg}
      className="picture-handles"
      data-mark={onMark ? true : undefined}
      data-locked={p.locked || undefined}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={(e) => {
        const box = svg.current!.getBoundingClientRect();
        viewport.wheel(e.deltaY, e.clientX - box.left, e.clientY - box.top);
      }}
    >
      <polygon points={points} onPointerDown={down(false)} onClick={onMark && ((e) => { const m = at(e); if (m) onMark(m); })} />
      {!onMark && !p.locked && shown.map((c, i) => <rect key={i} x={c![0] - 5} y={c![1] - 5} width={10} height={10} onPointerDown={down(true)} />)}
      {marks?.length === 2 && <line x1={on(marks[0])![0]} y1={on(marks[0])![1]} x2={on(marks[1])![0]} y2={on(marks[1])![1]} />}
      {marks?.map((m, i) => <circle key={i} cx={on(m)![0]} cy={on(m)![1]} r={5} />)}
    </svg>
  );
}

type PanelProps = {
  picture: Picture; set: (change: Partial<Picture>, save?: boolean) => void;
  marks?: [number, number][]; calibrate: (on: boolean) => void;
  onSketch: () => void; onRemove: () => void;
};

export function PicturePanel({ picture: p, set, marks, calibrate, onSketch, onRemove }: PanelProps) {
  const u = useUnits();
  const [real, setReal] = useState("");
  const now = marks?.length === 2 ? Math.hypot(marks[1][0] - marks[0][0], marks[1][1] - marks[0][1]) : 0;
  const apply = () => {
    const want = Number(u.read(real));
    if (!now || !(want > 0)) return;
    const k = want / now, [ax, ay] = marks![0];
    set({ w: Math.round(p.w * k * 10) / 10, x: Math.round((ax + (p.x - ax) * k) * 10) / 10, y: Math.round((ay + (p.y - ay) * k) * 10) / 10 });
    setReal("");
    calibrate(false);
  };
  const num = (label: string, value: number, key: "offset" | "w" | "h") => (
    <Length label={label} value={String(Math.round(value * 100) / 100)} onCommit={(v) => Number.isFinite(Number(v)) && set(key === "h" ? { w: Number(v) * p.ratio } : { [key]: Number(v) })} />
  );
  return (
    <>
      <h2>{p.name}</h2>
      <p className="dim">Reference image on {p.on ? "a face" : `the ${planeName(p)} plane`}</p>
      {marks ? (
        <>
          <p>{marks.length < 2 ? `Click the ${marks.length ? "second" : "first"} point of a size you know.` : `These two points are ${u.show(String(Math.round(now * 100) / 100))} {u.unit} apart now.`}</p>
          {marks.length === 2 && (
            <form className="inline" onSubmit={(e) => (e.preventDefault(), apply())}>
              <input autoFocus aria-label="Real distance" placeholder="Real size" value={real} onChange={(e) => setReal(e.target.value)} />
              <span className="dim">{u.unit}</span>
              <button className="primary">Scale</button>
            </form>
          )}
          <button onClick={() => calibrate(false)}>Cancel</button>
        </>
      ) : (
        <>
          <button className="primary" onClick={() => calibrate(true)}>Calibrate size</button>
          <label className="field"><span>Opacity</span><input type="range" min={5} max={100} value={p.opacity} onChange={(e) => set({ opacity: Number(e.target.value) }, false)} onPointerUp={() => set({})} onKeyUp={() => set({})} onBlur={() => set({})} /></label>
          {num("Width", p.w, "w")}
          {num("Height", p.w / p.ratio, "h")}
          {num("Plane offset", p.offset, "offset")}
          <Field label="Angle (°)" value={String(p.angle)} onCommit={(v) => Number.isFinite(Number(v)) && set({ angle: Number(v) })} />
          <div className="seg">
            <button aria-pressed={p.flipX} onClick={() => set({ flipX: !p.flipX })}>Flip H</button>
            <button aria-pressed={p.flipY} onClick={() => set({ flipY: !p.flipY })}>Flip V</button>
            <button onClick={() => set({ angle: (p.angle + 90) % 360 })}>Turn 90°</button>
          </div>
          <label className="check"><input type="checkbox" checked={p.through} onChange={(e) => set({ through: e.target.checked })} /> Show through parts</label>
          <label className="check"><input type="checkbox" checked={p.locked} onChange={(e) => set({ locked: e.target.checked })} /> Lock in place</label>
          <button onClick={onSketch}>Sketch on this plane</button>
          <button className="danger" onClick={onRemove}>Remove image</button>
        </>
      )}
    </>
  );
}

type ListProps = {
  pictures: Picture[]; picked?: string; unseen: Set<string>; url: (file: string) => string | undefined;
  pick: (id: string) => void; show: (id: string, on: boolean) => void; menu: (picture: Picture) => Item[];
};

export function PictureList({ pictures, picked, unseen, url, pick, show, menu }: ListProps) {
  if (!pictures.length) return null;
  return (
    <>
      <h2 className="next">Images</h2>
      {pictures.map((p) => (
        <div key={p.id} className={p.id === picked ? "item on" : "item"} onContextMenu={menuFor(() => menu(p))}>
          <button className="grow" onClick={() => pick(p.id)}><img className="thumb" src={url(p.file)} alt="" /><span className={unseen.has(p.id) ? "cut off" : "cut"}>{p.name}</span></button>
          <button title={unseen.has(p.id) ? "Show" : "Hide"} aria-label={`${unseen.has(p.id) ? "Show" : "Hide"} ${p.name}`} onClick={() => show(p.id, unseen.has(p.id))}>{unseen.has(p.id) ? icons.eyeOff : icons.eye}</button>
        </div>
      ))}
    </>
  );
}
