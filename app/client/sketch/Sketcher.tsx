/** Draws one sketch on its plane, with typed sizes, snapping and dimensions. */
import { keys } from "../keys";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Pointer } from "react";
import { createPortal } from "react-dom";
import type { ConstraintKind, Dimension, Sketch } from "../api";
import type { Viewport } from "../scene";
import { Field, Length } from "../ui";
import { useUnits } from "../units";
import { AngleMark, Canvas, Measure, path, toPlane, toScreen, type View } from "./Canvas";
import { curves, regions } from "./cross";
import { alignedCorners, CLICKS, commit, LENGTHS, step, tangentArc, tangentAt, typed, type Locked } from "./draw";
import { angle, crossing, degrees, dist, onSegment, offLine, polar, pointsOf, RAD, round, through, turn, TAU, Model, arcPoints, inPlane, inSpace, type Space, bezierPoints, ellipsePoints, splinePoints, type P } from "./model";
import * as modify from "./modify";
import { piece, trim } from "./trim";
import { DEFAULT_SNAPS, free, snap, SNAPS, type SnapKind, type Snapped, type Under } from "./snap";
import { icon, keyTool, Toolbar } from "./toolbar";
import { Values } from "./Values";
import "./sketch.css";

const HINTS: Record<string, string> = {
  select: keys("Click to select, Shift for more, Delete removes. Drag a point or a curve to move it; hold Ctrl to snap."),
  line: "Click start and end. It goes on from the last point; Esc stops.",
  mid: "The middle first, then one end.",
  rect: "Two opposite corners.",
  crect: "The center, then a corner.",
  arect: "Two clicks for one side, one for the height.",
  circle: "The center, then the size.",
  circle3: "Three points on the circle.",
  ellipse: "Center, first radius, second radius.",
  arc3: "Start, end, then a point on the arc.",
  tarc: "Click the end of a line, then the end of the arc.",
  carc: "Center, start, end.",
  poly: "The center, then a corner.",
  poly2: "The center, then the middle of a side.",
  spline: "Click points. Double-click or Enter ends.",
  bez: "Click control points. Double-click or Enter ends.",
  point: "Click to place a point.",
  slot: "Both ends of the center line, then the width.",
  offset: "Click a curve, move to a side, type the distance, Enter.",
  fillet: "Click a corner, type the radius, Enter.",
  chamfer: "Click a corner, type the distance, Enter.",
  trim: "Click a piece, or drag across pieces, to remove it up to the nearest crossing. A curve that nothing crosses goes whole.",
  extend: "Click near one end of a line, type the length, Enter.",
  split: "Click a line, type where, Enter.",
  mirror: "Select the geometry first, then pick Mirror and click the line.",
  lpat: "Click a curve or select first, type counts and spacing, Enter.",
  cpat: "Click a curve or select first, type count, angle and center, Enter.",
  transform: "Click a curve or select first, type the move, angle and scale, Enter.",
  dim: "Click a line or circle, then where the number goes. Two points give a distance, two lines an angle.",
};
const SNAP_NAMES = { vertex: "Vertex", center: "Center", origin: "Origin", mid: "Midpoint", inter: "Intersection", curve: "On curve" };

type Pick = { e?: number; pt?: number };
/** Points being set to exact places: after a drag, or for a clicked vertex. */
type Moved = { ids: number[]; at: P[]; d: P; vertex: boolean; typed: Locked; done: boolean };
type Drag =
  | { kind: "pan" | "turn"; from: [number, number] }
  | { kind: "points"; ids: number[]; at: P[]; from: P; bends: { id: number; q: never }[]; single: boolean; moved: boolean; to?: number; curves: number[] }
  | { kind: "dim"; d: Dimension; from: [number, number]; moved: boolean }
  | { kind: "trim"; from: P; cut: boolean };

type Props = {
  start: Sketch;
  onDone: (sketch: Sketch) => Promise<boolean>;
  onCancel: () => void;
  /** The parts and other sketches as they show on the plane, to snap to. */
  under?: Under;
  /** The 3D view that it is drawn in, and where its plane is there. */
  viewport: Viewport;
  space: Space;
  /** Whether the model shows, and with what was made after the sketch. */
  show: { model: boolean; final: boolean };
  onShow: (show: { model: boolean; final: boolean }) => void;
  /** Where the tool bar, the panel and the drawing go. */
  slots: { tools: HTMLElement; panel: HTMLElement; board: HTMLElement };
};

export function Sketcher({ start, onDone, onCancel, under: below, viewport, space, show, onShow, slots }: Props) {
  const u = useUnits();
  /** What was typed, with the lengths in mm. */
  const inMm = (set: Locked): Locked => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, LENGTHS.has(k) ? u.read(v) : v]));
  const [, setTick] = useState(0);
  const redraw = () => setTick((n) => n + 1);
  const state = useRef({
    model: new Model(start),
    tool: start.entities.length ? "select" : "line",
    cons: false,
    clicks: [] as Snapped[],
    /** Sizes typed for this shape. */
    typed: {} as Locked,
    /** The same, kept from earlier clicks of the shape. */
    kept: {} as Locked,
    selected: [] as Pick[],
    target: undefined as modify.Target | undefined,
    moved: undefined as Moved | undefined,
    drag: undefined as Drag | undefined,
    editing: undefined as number | undefined,
    snaps: { ...DEFAULT_SNAPS },
    mouse: [0, 0] as P,
    ctrl: false,
    over: false,
    undo: [] as ReturnType<Model["data"]>[],
    view: { z: 4, w: 800, h: 600 } as View,
    note: "",
  });
  const s = state.current;
  const { model, view } = s;
  Object.assign(view, {
    z: viewport.scale,
    to: (p: P) => viewport.project(inSpace(space, p)) ?? [-1e5, -1e5],
    from: (px: P) => {
      const hit = viewport.onPlane(px, space.o, space.n);
      return hit ? (inPlane(space, hit).slice(0, 2) as P) : [0, 0];
    },
  });
  const svg = useRef<SVGSVGElement>(null);

  /** Square on the plane, with what is drawn (or the face under it) in the middle. */
  const look = () => {
    const own = [...s.model.points.keys()].map((id) => s.model.at(id));
    const around = own.length ? own : start.on ? (below?.lines ?? []).filter((l) => !l.off).flatMap((l) => [l.a, l.b]) : [];
    const xs = around.map((p) => p[0]), ys = around.map((p) => p[1]);
    const mid: P = around.length ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : [0, 0];
    const half = around.length ? Math.max(20, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.2 : 0;
    // With nothing to frame, 4 pixels to the mm.
    viewport.face(space.x, space.y, space.n, inSpace(space, mid), half || svg.current!.parentElement!.clientHeight / 8);
  };

  useLayoutEffect(() => {
    const box = svg.current!.parentElement!;
    const resize = new ResizeObserver(() => {
      Object.assign(s.view, { w: box.clientWidth, h: box.clientHeight });
      redraw();
    });
    resize.observe(box);
    const back = viewport.remember();
    const drawn = viewport.drawn(redraw);
    viewport.grid(false);
    look();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.current!.getBoundingClientRect();
      viewport.wheel(e.deltaY, e.clientX - r.left, e.clientY - r.top);
    };
    const el = svg.current!;
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      resize.disconnect();
      drawn();
      el.removeEventListener("wheel", wheel);
      viewport.grid(true);
      back();
    };
  }, []);

  const say = (note: string) => {
    s.note = note;
    redraw();
    setTimeout(() => {
      if (s.note === note) {
        s.note = "";
        redraw();
      }
    }, 3000);
  };
  const save = () => void s.undo.push(model.data());
  const picked = () => s.selected.flatMap((p) => (p.e !== undefined && model.entity(p.e) ? [p.e] : []));
  const skipped = () => new Set(s.drag?.kind === "points" ? s.drag.ids : []);
  const snapped = () => snap(model, s.snaps, s.mouse, 10 / view.z, skipped(), u.snap, below);

  const reset = () => {
    s.clicks = [];
    s.typed = {};
    s.kept = {};
    s.target = undefined;
    s.moved = undefined;
    s.editing = undefined;
  };

  const undo = () => {
    if (s.clicks.length || s.target) reset();
    else {
      const last = s.undo.pop();
      if (last) model.restore(last);
      s.selected = [];
      s.moved = undefined;
    }
    redraw();
  };

  const constrain = (t: ConstraintKind | "fix") => {
    const lines = picked().filter((id) => model.line(id));
    const two = t === "par" || t === "perp" || t === "equal";
    if (t === "fix" && s.selected.length) {
      save();
      for (const p of s.selected) {
        for (const id of p.pt !== undefined ? [p.pt] : pointsOf(model.entity(p.e!)!)) model.points.get(id)!.fixed = !model.points.get(id)!.fixed;
      }
    } else if (two && lines.length === 2) {
      save();
      model.constraints.push({ t: t as ConstraintKind, e: lines[0], f: lines[1] });
    } else if ((t === "horiz" || t === "vert") && lines.length) {
      save();
      for (const e of lines) model.constraints.push({ t, e });
    } else return say(`Select ${two ? "two lines" : t === "fix" ? "something" : "a line"} first.`);
    model.solve();
    s.selected = [];
    redraw();
  };

  const pick = (tool: string) => {
    if (tool === "cons") {
      const ids = picked();
      if (ids.length) {
        save();
        for (const id of ids) model.entity(id)!.cons = !model.entity(id)!.cons;
      } else s.cons = !s.cons;
      return redraw();
    }
    if (["horiz", "vert", "par", "perp", "equal", "fix"].includes(tool)) return constrain(tool as ConstraintKind | "fix");
    reset();
    if (!["mirror", ...modify.COPIES].includes(tool)) s.selected = [];
    s.tool = tool;
    (document.activeElement as HTMLElement | null)?.blur?.();
    redraw();
  };

  const place = (click: Snapped, set: Locked) => {
    s.clicks.push(click);
    Object.assign(s.kept, inMm(set));
    s.typed = {};
    if (s.clicks.length >= CLICKS[s.tool]) finishShape();
    redraw();
  };

  const finishShape = () => {
    save();
    commit(model, s.snaps, s.cons, { tool: s.tool, clicks: s.clicks, typed: s.kept }, 20 / view.z);
    const last = s.clicks.at(-1)!;
    // A line goes on from where it ended.
    const next = s.tool === "line" ? [...model.points.keys()].find((id) => dist(model.at(id), last.p) < 0.05) : undefined;
    s.clicks = next === undefined ? [] : [{ p: model.at(next), id: next, kind: "vertex", rank: 0 }];
    s.kept = {};
  };

  /** Enter, or ✓. */
  const confirm = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (modify.MODIFY.includes(s.tool)) return change();
    if ((s.tool === "spline" || s.tool === "bez") && !Object.keys(s.typed).length) {
      if (s.clicks.length > 1) finishShape();
      return redraw();
    }
    const now = step(model, s.tool, s.clicks, inMm(s.typed), snapped().p);
    if (!now) return;
    if (s.tool === "tarc" && !s.clicks.length) return say("Click the end of a line to start.");
    const there = [...model.points.keys()].find((id) => dist(model.at(id), now.point) < 0.01);
    place(there === undefined ? free(now.point) : { p: model.at(there), id: there, kind: "vertex", rank: 0 }, s.typed);
  };

  const change = () => {
    const before = model.data();
    const why = modify.apply(model, s.tool, s.target, picked(), inMm(s.typed), s.mouse);
    if (why) return say(why);
    s.undo.push(before);
    reset();
    s.selected = [];
    redraw();
  };

  const hit = (m: P): Pick | undefined => {
    const reach = 9 / view.z;
    for (const id of model.points.keys()) if (dist(model.at(id), m) < reach) return { pt: id };
    for (const e of model.entities) {
      const q = model.samples(e);
      if (q.some((p, i) => i && dist(onSegment(q[i - 1], p, m), m) < reach)) return { e: e.id };
    }
  };

  const addDimension = (d: Omit<Dimension, "id" | "at">, v: number, at: P) => {
    save();
    const made = { ...d, id: model.id(), v: round(v), at };
    model.dimensions.push(made);
    s.editing = made.id;
    s.selected = [];
    redraw();
  };

  const dimensionClick = (m: P) => {
    const h = hit(m), first = s.selected.length === 1 ? s.selected[0] : undefined;
    const of = (id: number) => {
      const e = model.entity(id)!;
      if (e.t === "line") addDimension({ t: "len", e: id, v: 0 }, dist(model.at(e.a), model.at(e.b)), m);
      else if (e.t === "circle") addDimension({ t: "dia", e: id, v: 0 }, e.r * 2, m);
      else if (e.t === "arc") addDimension({ t: "rad", e: id, v: 0 }, model.radius(e), m);
      else {
        s.selected = [];
        say("Lines, circles and arcs can be dimensioned.");
      }
    };
    if (!h) return first?.e !== undefined ? of(first.e) : void ((s.selected = []), redraw());
    if (first?.pt !== undefined && h.pt !== undefined && first.pt !== h.pt) return addDimension({ t: "pp", a: first.pt, b: h.pt, v: 0 }, dist(model.at(first.pt), model.at(h.pt)), m);
    if (first?.e !== undefined && h.e !== undefined && first.e !== h.e) {
      const e = model.line(first.e), f = model.line(h.e);
      if (e && f) {
        let v = turn(angle(model.at(f.a), model.at(f.b)) - angle(model.at(e.a), model.at(e.b))) / RAD;
        if (v > 180) v = 360 - v;
        return addDimension({ t: "angle", e: e.id, f: f.id, v: 0 }, v, m);
      }
    }
    if (h.e !== undefined && (first?.e === h.e || !model.line(h.e))) return of(h.e);
    s.selected = [h];
    redraw();
  };

  const modifyClick = (m: P) => {
    const h = hit(m), tool = s.tool;
    if (s.target && tool === "offset") return change();
    if (tool === "fillet" || tool === "chamfer") {
      if (h?.pt === undefined || model.linesAt(h.pt).length !== 2) return say("Click a corner where two lines meet.");
      s.target = { pt: h.pt };
    } else if (h?.e === undefined) {
      return s.target || picked().length ? change() : say("Click a curve first.");
    } else if (tool === "offset") s.target = { e: h.e };
    else if (tool === "extend" || tool === "split") {
      const e = model.line(h.e);
      if (!e) return say("This works on lines.");
      const a = model.at(e.a), length = dist(a, model.at(e.b));
      s.target = { e: e.id, at: round(length / 2), end: dist(a, m) < length / 2 ? "a" : "b" };
    } else if (tool === "mirror") {
      if (!model.line(h.e)) return say("The mirror has to be a line.");
      const ids = picked().filter((id) => id !== h.e);
      if (!ids.length) return say("Select the geometry first, then pick Mirror and click the line.");
      save();
      modify.mirror(model, h.e, ids);
      s.selected = [];
    } else s.selected = modify.chain(model, h.e).map((e) => ({ e }));
    redraw();
  };

  const local = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const down = (e: Pointer<SVGSVGElement>) => {
    // Keeps the caret where it is.
    e.preventDefault();
    s.mouse = toPlane(view, local(e));
    const capture = () => svg.current!.setPointerCapture(e.pointerId);
    if (e.button) {
      // As in the 3D view: the right button turns, the middle one (or Ctrl and right) moves.
      s.drag = { kind: e.button === 2 && !e.ctrlKey ? "turn" : "pan", from: [e.clientX, e.clientY] };
      return capture();
    }
    s.moved = undefined;
    const label = (e.target as Element).getAttribute("data-dim");
    if (label) {
      const d = model.dimensions.find((x) => x.id === Number(label))!;
      if (s.tool === "select") {
        s.drag = { kind: "dim", d, from: [e.clientX, e.clientY], moved: false };
        capture();
      } else s.editing = d.id;
      return redraw();
    }
    s.editing = undefined;
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (s.tool === "dim") return dimensionClick(s.mouse);
    if (s.tool === "trim") {
      const drag = { kind: "trim" as const, from: s.mouse, cut: false };
      s.drag = drag;
      capture();
      cutAt(s.mouse, drag);
      return redraw();
    }
    if (s.tool === "select") {
      const h = hit(s.mouse);
      if (!e.shiftKey) s.selected = [];
      if (h) {
        s.selected.push(h);
        const curves = picked();
        const ids = h.pt !== undefined ? [h.pt] : [...new Set(curves.flatMap((id) => pointsOf(model.entity(id)!)))];
        save();
        s.drag = { kind: "points", ids, at: ids.map((id) => model.at(id)), from: s.mouse, bends: [], single: h.pt !== undefined, moved: false, curves: h.pt !== undefined ? [] : curves };
        capture();
      }
      return redraw();
    }
    if (modify.MODIFY.includes(s.tool)) return modifyClick(s.mouse);
    const at = snapped();
    if (s.tool === "tarc" && !s.clicks.length && (at.id === undefined || !model.linesAt(at.id).length)) return say("Start the tangent arc on the end of a line.");
    const set = s.typed;
    if (Object.keys(set).length) {
      const now = step(model, s.tool, s.clicks, inMm(set), at.p)!;
      return place(free(now.point), set);
    }
    place(at, set);
  };

  /** One gesture of Trim is one step to undo. */
  const cutAt = (m: P, drag: { cut: boolean }) => {
    const found = piece(model, m, 9 / view.z);
    if (!found) return;
    if (!drag.cut) save();
    drag.cut = true;
    trim(model, found);
    s.selected = [];
  };

  /** Cuts what the pointer really crossed on its way, so that a drag does not take the neighbors. */
  const trimAlong = (drag: { from: P; cut: boolean }) => {
    const from = drag.from, to = s.mouse, n = Math.ceil((dist(from, to) * view.z) / 4) || 1;
    const along = (i: number): P => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n];
    for (let i = 1; i <= n; i++) {
      for (const id of curves(model).map((c) => c.e.id)) {
        const c = curves(model).find((c) => c.e.id === id);
        if (!c) continue;
        const q = c.steps.map(c.at);
        const x = q.slice(1).map((p, k) => crossing(along(i - 1), along(i), q[k], p)).find((p) => p !== undefined);
        if (x) cutAt(x, drag);
      }
    }
    drag.from = to;
  };

  /** Moves the dragged points by as far as the pointer went, or to what they can snap to. */
  const dragTo = () => {
    const drag = s.drag;
    if (drag?.kind !== "points") return;
    let d: P = [s.mouse[0] - drag.from[0], s.mouse[1] - drag.from[1]];
    if (!drag.moved && Math.hypot(...d) * view.z < 3) return;
    drag.moved = true;
    drag.to = undefined;
    if (s.snaps.move || s.ctrl) {
      if (drag.single) {
        const to = snap(model, s.snaps, s.mouse, 10 / view.z, skipped(), u.snap, below);
        drag.to = to.id;
        d = [to.p[0] - drag.at[0][0], to.p[1] - drag.at[0][1]];
      } else {
        // The ends, the middles of the lines and the spot that was grabbed can all land on something.
        const mids = drag.curves.flatMap((id) => {
          const e = model.line(id);
          if (!e) return [];
          const a = drag.at[drag.ids.indexOf(e.a)], b = drag.at[drag.ids.indexOf(e.b)];
          return [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P];
        });
        let best: { rank: number; off: P } | undefined;
        [...drag.at, ...mids, drag.from].forEach((a, i) => {
          const to: P = [a[0] + d[0], a[1] + d[1]];
          const found = snap(model, s.snaps, to, 10 / view.z, skipped(), u.snap, below);
          if (i >= drag.at.length && (found.kind === "grid" || found.kind === "free")) return;
          const off: P = [found.p[0] - to[0], found.p[1] - to[1]];
          const rank = found.rank * 1e6 + Math.hypot(...off);
          if (!best || rank < best.rank) best = { rank, off };
        });
        if (best) d = [d[0] + best.off[0], d[1] + best.off[1]];
      }
    } else d = free(d).p;
    movePoints(drag.ids, drag.at, d);
    s.moved = { ids: drag.ids, at: drag.at, d, vertex: false, typed: {}, done: false };
  };

  const movePoints = (ids: number[], at: P[], d: P) => {
    const held = ids.filter((id) => model.points.has(id) && !model.points.get(id)!.fixed);
    for (const id of held) {
      const a = at[ids.indexOf(id)];
      model.place(id, [a[0] + d[0], a[1] + d[1]]);
      model.points.get(id)!.fixed = true;
    }
    model.solve();
    for (const id of held) model.points.get(id)!.fixed = false;
  };

  const move = (e: Pointer<SVGSVGElement>) => {
    s.mouse = toPlane(view, local(e));
    s.ctrl = e.ctrlKey || e.metaKey;
    s.over = true;
    const drag = s.drag;
    if (drag?.kind === "pan" || drag?.kind === "turn") {
      const [x, y] = [e.clientX - drag.from[0], e.clientY - drag.from[1]];
      if (drag.kind === "pan") viewport.pan(x, y);
      else viewport.rotate(x * 0.008, y * 0.008);
      drag.from = [e.clientX, e.clientY];
    } else if (drag?.kind === "dim") {
      if (Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) > 3) drag.moved = true;
      if (drag.moved) drag.d.at = s.mouse;
    } else if (drag?.kind === "trim") trimAlong(drag);
    else dragTo();
    redraw();
  };

  const up = () => {
    const drag = s.drag;
    s.drag = undefined;
    if (!drag) return;
    if (drag.kind === "dim" && !drag.moved) s.editing = drag.d.id;
    if (drag.kind === "points") {
      if (!drag.moved) {
        s.undo.pop();
        if (drag.single) {
          const ids = [...new Set([drag.ids[0], ...s.selected.flatMap((p) => (p.pt === undefined ? [] : [p.pt]))])];
          s.moved = { ids, at: ids.map((id) => model.at(id)), d: [0, 0], vertex: true, typed: {}, done: true };
        }
      } else if (drag.single && drag.to !== undefined && model.points.has(drag.to)) {
        model.join(drag.ids[0], drag.to);
        s.moved = undefined;
        s.selected = [];
      } else if (s.moved) s.moved.done = true;
    }
    redraw();
  };

  const setMoved = (k: string, text: string) => {
    const m = s.moved!;
    // Cancel takes all of the typing back in one step.
    if (m.vertex && !Object.keys(m.typed).length) save();
    m.typed[k] = text;
    const i = k === "x" ? 0 : 1, v = typed(u.read(text));
    if (!Number.isNaN(v)) {
      m.d[i] = v - (m.vertex ? m.at[0][i] : 0);
      movePoints(m.ids, m.at, m.d);
    }
    redraw();
  };
  const closeMoved = (keep: boolean) => {
    const m = s.moved;
    s.moved = undefined;
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (!keep && m && (!m.vertex || Object.keys(m.typed).length)) undo();
    redraw();
  };
  const removePoint = (id: number) => {
    s.moved = undefined;
    save();
    model.removePoint(id);
    s.selected = [];
    redraw();
  };

  const setDimension = (id: number, v: number) => {
    if (!(v > 0)) return say("It has to be a number more than 0.");
    save();
    model.dimensions.find((d) => d.id === id)!.v = v;
    model.solve();
    redraw();
  };

  const finish = () => {
    if (!model.entities.length) return onCancel();
    void onDone({ ...start, ...model.data() });
  };

  // The newest handler, without listening again on every draw.
  const onKey = useRef<(e: KeyboardEvent) => void>(undefined);
  onKey.current = (e) => {
    if (e.key === "Control" || e.key === "Meta") {
      s.ctrl = e.type === "keydown";
      dragTo();
      return redraw();
    }
    if (e.type !== "keydown" || document.querySelector("[aria-modal]")) return;
    const target = e.target as HTMLElement;
    const inValues = target instanceof HTMLInputElement && !!target.closest(".values");
    if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) && !inValues) return;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const key = e.key.toUpperCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "Z") {
        stop();
        (target as HTMLElement).blur?.();
        undo();
      }
      return;
    }
    const values = s.moved?.done ? s.moved.typed : s.typed;
    // A number typed anywhere goes to the first box.
    const box = inValues ? (target as HTMLInputElement) : /^[\d.\-]$/.test(e.key) ? document.querySelector<HTMLInputElement>(".values input") : null;
    const k = box?.dataset.k;
    // The first key replaces the value that follows the pointer.
    if (k && !(k in values) && /^[\d.\-]$/.test(e.key)) {
      // Emptied here and typed by the browser, so that keys in quick succession are all kept.
      box!.focus();
      box!.value = "";
      return;
    }
    if (e.key === "Enter") {
      stop();
      if (s.moved?.done) return closeMoved(true);
      return confirm();
    }
    if (e.key === "Escape") {
      stop();
      if (s.moved?.done) return closeMoved(false);
      if (Object.keys(s.typed).length) s.typed = {};
      else if (s.clicks.length || s.target) reset();
      else return pick("select");
      (target as HTMLElement).blur?.();
      return redraw();
    }
    if (e.key === "Tab") {
      const all = [...document.querySelectorAll<HTMLInputElement>(".values input")];
      if (!all.length) return;
      stop();
      const i = all.indexOf(target as HTMLInputElement);
      const next = all[(i + (e.shiftKey ? all.length - 1 : 1)) % all.length] ?? all[0];
      next.focus();
      return next.select();
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (s.moved?.vertex && e.key === "Delete" && !Object.keys(s.moved.typed).length) {
        stop();
        return removePoint(s.moved.ids[0]);
      }
      if (inValues || !s.selected.length) return;
      stop();
      save();
      for (const p of s.selected) {
        if (p.e !== undefined && model.entity(p.e)) model.remove(p.e);
        if (p.pt !== undefined && model.points.has(p.pt)) model.removePoint(p.pt);
      }
      s.selected = [];
      return redraw();
    }
    if (/^[A-Z]$/.test(key)) {
      stop();
      const tool = keyTool(key);
      if (tool) pick(tool);
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey.current?.(e);
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
    };
  }, []);

  const at = snapped();
  const mouse = toScreen(view, s.mouse);
  const modifying = modify.MODIFY.includes(s.tool);
  const current = modifying || s.moved ? undefined : step(model, s.tool, s.clicks, inMm(s.typed), at.p);
  const changeFields = modifying && !s.moved ? modify.fields(s.tool, s.target, picked().length, inMm(s.typed)) : [];
  const set = Object.keys(s.typed).length > 0;
  const showSnap = !set && (!!current || s.tool === "dim" || (s.drag?.kind === "points" && s.drag.moved && (s.snaps.move || s.ctrl)));
  const editing = model.dimensions.find((d) => d.id === s.editing);

  return (
    <>
      {createPortal(<Toolbar tool={s.tool} cons={s.cons} onPick={pick} />, slots.tools)}
      {createPortal(
        <>
          <svg
            ref={svg}
            className="board"
            aria-label="Sketch"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={() => ((s.over = false), redraw())}
            onDoubleClick={() => {
              if (s.tool !== "spline" && s.tool !== "bez") return;
              s.clicks.pop();
              if (s.clicks.length > 1) finishShape();
              redraw();
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Canvas
              view={view}
              model={model}
              selected={s.selected}
            >
              {current && <Ghost view={view} model={model} tool={s.tool} clicks={s.clicks} point={current.point} sides={current.fields.find((f) => f.k === "n")?.v} sweep={current.fields.find((f) => f.k === "s")?.v} radius={current.fields.find((f) => f.k === "r")?.v} />}
              {s.tool === "trim" && s.over && !s.drag && <TrimPreview view={view} points={piece(model, s.mouse, 9 / view.z)?.points} />}
              {modifying && <ModifyPreview view={view} model={model} state={{ ...s, typed: inMm(s.typed) }} ids={picked()} />}
              {showSnap && at.kind !== "grid" && at.kind !== "free" && <SnapMark view={view} at={at} />}
            </Canvas>
          </svg>
          <div className="over snaps">
            <label className="check"><input type="checkbox" checked={show.model} onChange={(e) => onShow({ ...show, model: e.target.checked })} />Show model</label>
            {start.id && <label className="check"><input type="checkbox" checked={show.final} onChange={(e) => onShow({ ...show, final: e.target.checked })} />Final</label>}
            <span className="dim label">Snap</span>
            {SNAPS.map(([id, name]) => (
              <button key={id} title={name} aria-label={name} aria-pressed={s.snaps[id as SnapKind]} onClick={() => ((s.snaps[id] = !s.snaps[id]), redraw())}>
                {icon(id === "mid" ? "midpoint" : id)}
              </button>
            ))}
            <button title="Square on the sketch plane" onClick={look}>Look at</button>
          </div>
          <div className="over bottom" role="status">{s.note || HINTS[s.tool]}</div>
          {current && (s.over || s.clicks.length > 0 || set) && (
            <Values fields={current.fields} typed={s.typed} at={[mouse[0] + 22, mouse[1] + 30]} setting={set} onType={(k, text) => ((s.typed[k] = text), redraw())} onOk={confirm} onCancel={() => ((s.typed = {}), redraw())} />
          )}
          {changeFields.length > 0 && <Values fields={changeFields} typed={s.typed} at={[28, 68]} setting onType={(k, text) => ((s.typed[k] = text), redraw())} onOk={confirm} onCancel={() => (reset(), redraw())} />}
          {s.moved && model.points.has(s.moved.ids[0]) && (
            <Values
              fields={(["x", "y"] as const).map((k, i) => ({ k, label: s.moved!.vertex ? k.toUpperCase() : `Moved in ${k.toUpperCase()}`, v: round((s.moved!.vertex ? s.moved!.at[0][i] : 0) + s.moved!.d[i]), unit: "mm" }))}
              typed={s.moved.typed}
              at={[toScreen(view, model.at(s.moved.ids[0]))[0] + 24, toScreen(view, model.at(s.moved.ids[0]))[1] + 28]}
              setting={s.moved.done}
              onType={setMoved}
              onOk={() => closeMoved(true)}
              onCancel={() => closeMoved(false)}
            >
              {s.moved.vertex && model.linesAt(s.moved.ids[0]).length === 2 &&
                (["fillet", "chamfer"] as const).map((tool) => (
                  <button key={tool} title={`${tool === "fillet" ? "Fillet" : "Chamfer"} this corner`} aria-label={`${tool === "fillet" ? "Fillet" : "Chamfer"} this corner`} onClick={() => {
                    const pt = s.moved!.ids[0];
                    pick(tool);
                    s.target = { pt };
                    redraw();
                  }}>{icon(tool)}</button>
                ))}
              {s.moved.vertex && <button title="Delete vertex (Del)" aria-label="Delete vertex" onClick={() => removePoint(s.moved!.ids[0])}>{icon("close")}</button>}
            </Values>
          )}
          {editing && (
            <DimensionInput
              key={editing.id}
              value={editing.t === "angle" ? String(editing.v) : u.show(String(editing.v))}
              at={toScreen(view, editing.at)}
              onDone={(text) => {
                const v = text === undefined ? undefined : typed(editing.t === "angle" ? text : u.read(text));
                s.editing = undefined;
                if (v !== undefined && v > 0 && v !== editing.v) {
                  save();
                  model.dimensions.find((d) => d.id === editing.id)!.v = v;
                  model.solve();
                }
                redraw();
              }}
            />
          )}
        </>,
        slots.board,
      )}
      {createPortal(
        <>
          <h2>{start.name || "New sketch"}</h2>
          <div className="fact"><span>Plane</span><span className="dim">{start.on ? "Face of a part" : start.plane[0].toUpperCase() + start.plane.slice(1)}</span></div>
          <h2 className="next">Dimensions</h2>
          {model.dimensions.map((d) => (
            <div className="row" key={d.id}>
              <div className="grow">
                {d.t === "angle"
                  ? <Field label="Angle" unit="°" value={String(d.v)} onCommit={(text) => setDimension(d.id, typed(text))} />
                  : <Length label={{ len: "Length", pp: "Distance", dia: "Diameter", rad: "Radius" }[d.t]} value={String(d.v)} onCommit={(text) => setDimension(d.id, typed(text))} />}
              </div>
              <button title="Delete dimension" aria-label="Delete dimension" onClick={() => (save(), (model.dimensions = model.dimensions.filter((x) => x.id !== d.id)), redraw())}>{icon("close")}</button>
            </div>
          ))}
          {!model.dimensions.length && <p className="dim">Press D, click a line or circle, then click where the number goes.</p>}
          <h2 className="next">Geometry</h2>
          <p className="dim">{model.entities.length} curves, {model.constraints.length} constraints, {regions(model).length} closed regions</p>
          {model.constraints.length > 0 && <button onClick={() => (save(), (model.constraints = model.constraints.filter((c) => !s.selected.some((p) => p.e === c.e || p.e === c.f))), redraw())} disabled={!picked().length}>Remove constraints of selection</button>}
          <div className="row">
            <button className="primary" onClick={finish}>Finish sketch</button>
            <button onClick={onCancel}>Cancel</button>
          </div>
        </>,
        slots.panel,
      )}
    </>
  );
}

/** `onDone` gets the new text, or nothing if it was left as it was. */
function DimensionInput({ value, at, onDone }: { value: string; at: P; onDone: (text?: string) => void }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => input.current?.select(), []);
  const end = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(keep && text !== value ? text : undefined);
  };
  return (
    <input
      ref={input}
      className="dimension"
      aria-label="Dimension"
      style={{ left: at[0] - 42, top: at[1] - 14 }}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") end(true);
        if (e.key === "Escape") end(false);
      }}
      onBlur={() => end(true)}
    />
  );
}

function SnapMark({ view, at }: { view: View; at: Snapped }) {
  const [x, y] = toScreen(view, at.p);
  const shape = at.kind === "mid" ? `M${x} ${y - 7}l7 12h-14z` : at.kind === "inter" ? `M${x - 6} ${y - 6}l12 12m0-12l-12 12` : `M${x - 6} ${y - 6}h12v12h-12z`;
  return (
    <g className="snapped">
      {at.kind === "center" ? <circle cx={x} cy={y} r={7} /> : <path d={shape} />}
      <text className="mark" x={x + 10} y={y + 18}>{at.label ?? SNAP_NAMES[at.kind as keyof typeof SNAP_NAMES]}</text>
    </g>
  );
}

type GhostProps = { view: View; model: Model; tool: string; clicks: Snapped[]; point: P; sides?: number; sweep?: number; radius?: number };

/** What the next click would give, with its sizes on the plane. */
function Ghost({ view, model, tool, clicks, point: q, sides, sweep, radius }: GhostProps) {
  const u = useUnits();
  const len = (mm: number) => u.show(String(round(mm)));
  const p = clicks.map((c) => c.p), a = p[0], k = p.length;
  const curves: { points: P[]; close?: boolean }[] = [];
  const sizes: React.ReactNode[] = [];
  const add = (points: P[], close = false) => curves.push({ points, close });
  const size = (from: P, to: P, text?: string, off?: number) => sizes.push(<Measure key={sizes.length} view={view} a={from} b={to} text={text ?? len(dist(from, to))} off={off} />);
  const line = (from: P, to: P) => {
    size(from, to);
    sizes.push(<AngleMark key={sizes.length} view={view} at={from} degrees={degrees(from, to)} />);
  };
  const circle = (c: P, r: number) => add(arcPoints(c, r, 0, TAU));
  if (k) {
    if (tool === "line" || tool === "mid") {
      const from: P = tool === "mid" ? [2 * a[0] - q[0], 2 * a[1] - q[1]] : p[k - 1];
      add([from, q]);
      line(from, q);
    } else if (tool === "rect" || tool === "crect") {
      const from: P = tool === "crect" ? [2 * a[0] - q[0], 2 * a[1] - q[1]] : a;
      add([from, [q[0], from[1]], q, [from[0], q[1]]], true);
      const lo: P = [Math.min(from[0], q[0]), Math.min(from[1], q[1])], hi: P = [Math.max(from[0], q[0]), Math.max(from[1], q[1])];
      size(lo, [hi[0], lo[1]]);
      size([hi[0], lo[1]], hi);
    } else if (tool === "circle") {
      const r = dist(a, q);
      circle(a, r);
      size(polar(a, r, Math.PI), polar(a, r, 0), `⌀${len(2 * r)}`, 0);
    } else if (tool === "poly" || tool === "poly2") {
      const n = Math.min(100, Math.max(3, Math.round(sides ?? 6))), outer = tool === "poly2";
      const r = dist(a, q) / (outer ? Math.cos(Math.PI / n) : 1), a0 = angle(a, q) + (outer ? Math.PI / n : 0);
      add(Array.from({ length: n }, (_, i) => polar(a, r, a0 + (i * TAU) / n)), true);
      circle(a, dist(a, q));
      size(polar(a, -dist(a, q), angle(a, q)), q, `⌀${len(2 * dist(a, q))}`, 0);
    } else if (tool === "arect") {
      if (k === 1) {
        add([a, q]);
        line(a, q);
      } else {
        const c = alignedCorners([a, p[1], q]);
        add(c, true);
        size(c[0], c[1]);
        size(c[1], c[2]);
      }
    } else if (tool === "circle3") {
      const c = k === 2 ? through(a, p[1], q) : undefined;
      if (c) {
        circle(c.c, c.r);
        size(c.c, q, `⌀${len(2 * c.r)}`, 0);
      } else {
        add([a, q]);
        line(a, q);
      }
    } else if (tool === "arc3") {
      const c = k === 2 ? through(a, q, p[1]) : undefined;
      if (c) {
        let from = angle(c.c, a), to = angle(c.c, p[1]);
        if (turn(angle(c.c, q) - from) > turn(to - from)) [from, to] = [to, from];
        add(arcPoints(c.c, c.r, from, turn(to - from)));
        size(c.c, q, `R${len(c.r)}`, 0);
      } else {
        add([a, q]);
        line(a, q);
      }
    } else if (tool === "carc") {
      if (k === 1) {
        add([a, q]);
        line(a, q);
      } else {
        const r = dist(a, p[1]);
        add(arcPoints(a, r, angle(a, p[1]), (sweep ?? 0) * RAD));
        size(a, p[1], `R${len(r)}`, 0);
        size(a, q, `${round(sweep ?? 0)}°`, 0);
      }
    } else if (tool === "tarc") {
      const th = tangentAt(model, clicks[0].id!), h = (q[0] - a[0]) * -Math.sin(th) + (q[1] - a[1]) * Math.cos(th);
      const t = tangentArc(a, th, radius ?? 1, sweep ?? 0, h > 0);
      add(arcPoints(t.c, t.r, angle(t.c, t.from), (sweep ?? 0) * RAD));
      size(t.c, t.end, `R${len(t.r)} · ${round(sweep ?? 0)}°`, 0);
    } else if (tool === "ellipse") {
      if (k === 1) {
        add([a, q]);
        line(a, q);
      } else {
        add(ellipsePoints(a, dist(a, p[1]), offLine(a, p[1], q), angle(a, p[1])));
        size(a, p[1], undefined, 0);
        size(a, q, undefined, 0);
      }
    } else if (tool === "slot") {
      if (k === 1) {
        add([a, q]);
        line(a, q);
      } else {
        const b = p[1], h = dist(b, q), th = angle(a, b) + Math.PI / 2;
        add([polar(a, h, th), polar(b, h, th)]);
        add([polar(a, -h, th), polar(b, -h, th)]);
        add(arcPoints(b, h, th - Math.PI, Math.PI));
        add(arcPoints(a, h, th, Math.PI));
        size(polar(b, h, th), polar(b, -h, th), len(2 * h));
      }
    } else if (tool === "spline" || tool === "bez") {
      add(tool === "spline" ? splinePoints([...p, q]) : bezierPoints([...p, q]));
      line(p[k - 1], q);
    }
  }
  const [x, y] = toScreen(view, q);
  return (
    <>
      {curves.map((c, i) => <path key={i} className="l ghost" d={path(view, c.points, c.close)} />)}
      <g className="dim live">{sizes}</g>
      <circle className="pt" cx={x} cy={y} r={4} />
    </>
  );
}

function ModifyPreview({ view, model, state, ids }: { view: View; model: Model; state: { tool: string; target?: modify.Target; typed: Locked; mouse: P }; ids: number[] }) {
  const curves = modify.preview(model, state.tool, state.target, ids, state.typed, state.mouse, () => new Model({ ...model.data() }));
  const corner = state.target?.pt !== undefined && model.points.has(state.target.pt) ? toScreen(view, model.at(state.target.pt)) : undefined;
  return (
    <>
      {curves.map((c, i) => <path key={i} className="l ghost" d={path(view, c)} />)}
      {corner && <circle className="corner" cx={corner[0]} cy={corner[1]} r={6} />}
    </>
  );
}

/** A new, empty sketch. */
export const blank = (plane: Sketch["plane"]): Sketch => ({ id: "", name: "", plane, points: [], entities: [], constraints: [], dimensions: [] });

/** What a click would remove. */
function TrimPreview({ view, points }: { view: View; points?: P[] }) {
  return points?.length ? <path className="l trimmed" d={path(view, points)} /> : null;
}
