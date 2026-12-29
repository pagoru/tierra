/** Draw closed shapes seen from above, then type their exact sizes. */
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Extrude, type Shape, type Value, type Variables } from "./api";
import { icons } from "./icons";
import { Choice, Diameter, Length } from "./ui";
import { useUnits } from "./units";

type Box = { x: number; y: number; w: number; h: number; r: number };
type Tool = "rect" | "circle";

const valuesOf = (s: Shape): Value[] => (s.kind === "rect" ? [s.x, s.y, s.w, s.h, s.r] : [s.x, s.y, s.d, s.d, s.d]);

/** The numbers behind the typed values. The core works them out, so there is one set of rules. */
function useBoxes(shapes: Shape[], variables: Variables) {
  const [boxes, setBoxes] = useState<(Box | string)[]>([]);
  useEffect(() => {
    let current = true;
    void api.evaluate(variables, shapes.flatMap(valuesOf)).then((all) => {
      if (!current) return;
      setBoxes(shapes.map((_, i) => {
        const five = all.slice(i * 5, i * 5 + 5);
        const bad = five.find((v) => "Err" in v);
        if (bad) return (bad as { Err: string }).Err;
        const [x, y, w, h, r] = five.map((v) => (v as { Ok: number }).Ok);
        return w > 0 && h > 0 ? { x, y, w, h, r } : "sizes must be more than 0";
      }));
    });
    return () => void (current = false);
  }, [shapes, variables]);
  return boxes;
}

type Props = {
  title: string;
  start: Extrude;
  variables: Variables;
  /** The part as it is, seen from above, to draw on. */
  outline?: number[];
  canCut: boolean;
  onDone: (feature: Extrude) => Promise<boolean>;
  onCancel: () => void;
};

export function Sketch({ title, start, variables, outline, canCut, onDone, onCancel }: Props) {
  const u = useUnits();
  const [sketch, setSketch] = useState(start);
  const [tool, setTool] = useState<Tool>("rect");
  const [inside, setInside] = useState(false);
  const [drag, setDrag] = useState<[number, number, number, number]>();
  const [reach, setReach] = useState(60);
  const svg = useRef<SVGSVGElement>(null);
  const boxes = useBoxes(sketch.shapes, variables);
  const set = (change: Partial<Extrude>) => setSketch((s) => ({ ...s, ...change }));
  const setShape = (index: number, change: object) =>
    setSketch((s) => ({ ...s, shapes: s.shapes.map((old, i) => (i === index ? ({ ...old, ...change } as Shape) : old)) }));

  const lines = useMemo(() => {
    let d = "";
    for (let i = 0; outline && i < outline.length; i += 6) d += `M${outline[i]} ${-outline[i + 1]}L${outline[i + 3]} ${-outline[i + 4]}`;
    return d;
  }, [outline]);

  // Fits what is there at the start. Later it only zooms out, when something no longer fits.
  const fitted = useRef(!start.shapes.length && !outline);
  useEffect(() => {
    const far = boxes.flatMap((b) => (typeof b === "string" ? [] : [Math.abs(b.x) + b.w / 2, Math.abs(b.y) + b.h / 2]));
    for (let i = 0; outline && i < outline.length; i += 3) far.push(Math.abs(outline[i]), Math.abs(outline[i + 1]));
    if (!far.length) return;
    const most = Math.max(20, far.reduce((a, b) => Math.max(a, b)));
    const first = !fitted.current;
    fitted.current = true;
    setReach((r) => (first || most > r * 0.98 ? most * 1.25 : r));
  }, [boxes, outline]);

  const at = (e: React.PointerEvent): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    const snap = (n: number) => Math.round(Math.round(n / u.snap) * u.snap * 1e4) / 1e4;
    return [snap(p.x), snap(-p.y)];
  };
  const drawn = (): Shape | undefined => {
    if (!drag) return;
    const [x1, y1, x2, y2] = drag;
    const text = (n: number) => String(n);
    if (tool === "circle") {
      const d = Math.round((Math.hypot(x2 - x1, y2 - y1) * 2) / u.snap) * u.snap;
      return d ? { kind: "circle", x: text(x1), y: text(y1), d: text(d), inside } : undefined;
    }
    const [w, h] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
    return w && h ? { kind: "rect", x: text((x1 + x2) / 2), y: text((y1 + y2) / 2), w: text(w), h: text(h), r: "0", inside } : undefined;
  };
  const ghost = drawn();
  const draw = (kind: Shape["kind"], b: Box, className: string, key?: number) =>
    kind === "rect"
      ? <rect key={key} className={className} x={b.x - b.w / 2} y={-b.y - b.h / 2} width={b.w} height={b.h} rx={Math.max(0, b.r)} />
      : <circle key={key} className={className} cx={b.x} cy={-b.y} r={b.w / 2} />;
  const grid = u.grid(reach);

  return (
    <>
      <div className="view card sketch">
        <svg
          ref={svg}
          viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`}
          onWheel={(e) => setReach((r) => Math.min(2000, Math.max(5, r * (e.deltaY > 0 ? 1.15 : 1 / 1.15))))}
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag([...at(e), ...at(e)]);
          }}
          onPointerMove={(e) => drag && setDrag([drag[0], drag[1], ...at(e)])}
          onPointerCancel={() => setDrag(undefined)}
          onPointerUp={() => {
            if (ghost) set({ shapes: [...sketch.shapes, ghost] });
            setDrag(undefined);
          }}
        >
          <defs>
            <pattern id="grid" width={grid} height={grid} patternUnits="userSpaceOnUse"><path d={`M${grid} 0H0V${grid}`} className="grid" /></pattern>
          </defs>
          <rect x={-5000} y={-5000} width={10000} height={10000} fill="url(#grid)" />
          <path d="M-5000 0H5000M0 -5000V5000" className="axis" />
          <path d={lines} className="outline" />
          {sketch.shapes.map((s, i) => typeof boxes[i] === "object" && draw(s.kind, boxes[i], s.inside ? "shape inside" : "shape", i))}
          {ghost && draw(ghost.kind, ghost.kind === "rect" ? { x: +ghost.x, y: +ghost.y, w: +ghost.w, h: +ghost.h, r: 0 } : { x: +ghost.x, y: +ghost.y, w: +ghost.d, h: +ghost.d, r: 0 }, "shape ghost")}
        </svg>
        <div className="over top">
          <button aria-pressed={tool === "rect"} onClick={() => setTool("rect")}>Rectangle</button>
          <button aria-pressed={tool === "circle"} onClick={() => setTool("circle")}>Circle</button>
          <label className="check"><input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} />Cutout</label>
        </div>
        <div className="over bottom">
          {ghost ? (ghost.kind === "rect" ? u.size([+ghost.w, +ghost.h]) : u.round(ghost.d)) : `Drag to draw. It snaps to ${u.snapName}, and you can type exact sizes on the right.`}
        </div>
      </div>
      <aside className="side right card">
        <h2>{title}</h2>
        {canCut && <Choice label="Does" value={sketch.cut ? "cut" : "add"} options={[["add", "Add material"], ["cut", "Cut away"]]} onChange={(v) => set({ cut: v === "cut" })} />}
        <Length label="Depth" value={sketch.depth} onCommit={(depth) => set({ depth })} />
        <Length label="Starts at height" value={sketch.from} onCommit={(from) => set({ from })} />
        {sketch.shapes.map((s, i) => (
          <fieldset key={i}>
            <div className="row">
              <strong className="grow">{s.kind === "rect" ? "Rectangle" : "Circle"}</strong>
              <button title="Remove this shape" aria-label="Remove this shape" onClick={() => set({ shapes: sketch.shapes.filter((_, k) => k !== i) })}>{icons.close}</button>
            </div>
            {s.kind === "rect" ? (
              <>
                <Length label="Width" value={s.w} onCommit={(w) => setShape(i, { w })} />
                <Length label="Height" value={s.h} onCommit={(h) => setShape(i, { h })} />
                <Length label="Corner radius" value={s.r} onCommit={(r) => setShape(i, { r })} />
              </>
            ) : (
              <Diameter value={s.d} onCommit={(d) => setShape(i, { d })} />
            )}
            <Length label="Center X" value={s.x} onCommit={(x) => setShape(i, { x })} />
            <Length label="Center Y" value={s.y} onCommit={(y) => setShape(i, { y })} />
            <label className="check"><input type="checkbox" checked={s.inside} onChange={(e) => setShape(i, { inside: e.target.checked })} />Cutout</label>
            {typeof boxes[i] === "string" && <p className="bad">{boxes[i]}</p>}
          </fieldset>
        ))}
        {!sketch.shapes.length && <p className="dim">Draw a rectangle or a circle to start.</p>}
        <div className="row">
          <button className="primary" disabled={!sketch.shapes.length} onClick={() => void onDone(sketch)}>Finish sketch</button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </aside>
    </>
  );
}
