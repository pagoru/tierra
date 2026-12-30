/** The sizes over the 3D view: lines and numbers that follow the model as it turns. */
import { useEffect, useMemo, useReducer } from "react";
import type { Point } from "../api";
import type { Shown, Viewport } from "../scene";
import { useUnits } from "../units";
import { marksOf, type Drawn, type Mark } from "./marks";

type At = [number, number];

function arrow([x, y]: At, [fx, fy]: At) {
  const length = Math.hypot(fx - x, fy - y) || 1;
  const [dx, dy] = [((fx - x) / length) * 7, ((fy - y) / length) * 7];
  return <path d={`M${x} ${y}L${x + dx - dy * 0.4} ${y + dy + dx * 0.4}L${x + dx + dy * 0.4} ${y + dy - dx * 0.4}z`} />;
}

const line = (a: At, b: At, extension?: boolean) => <line className={extension ? "extension" : undefined} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;

function number([x, y]: At, text: string) {
  const width = text.length * 7 + 10;
  return (
    <>
      <rect x={x - width / 2} y={y - 9} width={width} height={18} rx={4} />
      <text x={x} y={y + 4}>{text}</text>
    </>
  );
}

function drawing(viewport: Viewport, mark: Mark) {
  const on = (p: Point) => viewport.project(p);
  if (mark.kind === "text") {
    const at = on(mark.at);
    return at && number(at, mark.text);
  }
  if (mark.kind === "leader") {
    const at = on(mark.at), to = on(mark.to), across = mark.across && on(mark.across);
    if (!at || !to) return null;
    return <>{across && line(across, to)}{line(to, at)}{arrow(to, at)}{number(at, mark.text)}</>;
  }
  const moved = (p: Point) => p.map((v, i) => v + mark.by[i]) as Point;
  const a = on(mark.a), b = on(mark.b), c = on(moved(mark.a)), d = on(moved(mark.b));
  // Seen end on, there is no length to show.
  if (!a || !b || !c || !d || Math.hypot(d[0] - c[0], d[1] - c[1]) < 12) return null;
  return <>{line(a, c, true)}{line(b, d, true)}{line(c, d)}{arrow(c, d)}{arrow(d, c)}{number([(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], mark.text)}</>;
}

export function Dimensions({ viewport, shown, sketches }: { viewport: Viewport; shown: Shown[]; sketches: Drawn[] }) {
  const u = useUnits();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => viewport.drawn(redraw), [viewport]);
  const marks = useMemo(() => marksOf(u, shown, sketches), [u.unit, u.circle("2").label, u.show("1.2345"), shown, sketches]);
  const drawn = marks.map((mark, i) => <g key={i}>{drawing(viewport, mark)}</g>);
  // The view's tilt-shift does not reach what lies over it: a soft copy shows where the view is soft.
  return (
    <>
      <svg className="sizes" aria-label="Dimensions on the model">{drawn}</svg>
      <svg className="sizes soft" aria-hidden="true">{drawn}</svg>
    </>
  );
}
