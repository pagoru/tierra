/** The icons of the view bar: small cubes drawn as the camera would see them, and two signs for the orbit. */
import type { ReactNode } from "react";
import { VIEWS, type Orbit, type Projection, type Side, type Style } from "./camera";

type Vector = [number, number, number];

const norm = (v: Vector) => v.map((c) => c / Math.hypot(...v)) as Vector;
const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The faces of a cube, by where they look: front, back, left, right, top, bottom, as in VIEWS. */
const FACES: Vector[] = [[0, -1, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, -1]];
const ISO = VIEWS.isometric as Vector;
/** The edges behind an isometric cube. */
const BEHIND = "M10 10V4.2M10 10l-5 2.9M10 10l5 2.9";

/** A cube seen from `from`: the outline of a face, when it is one of the three that show (or any, with `all`). */
function seen(from: Vector, size = 5, persp = 0) {
  const f = norm(from), r = norm(cross([0, 0, 1], f)), u = cross(f, r);
  const at = (p: Vector) => {
    const k = size * (1 + persp * dot(p, f));
    return `${(10 + dot(p, r) * k).toFixed(2)} ${(10 - dot(p, u) * k).toFixed(2)}`;
  };
  const outline = (normal: Vector) => {
    const i = normal.findIndex((c) => c), [j, k] = [0, 1, 2].filter((a) => a !== i);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p: Vector = [0, 0, 0];
      p[i] = normal[i];
      p[j] = a;
      p[k] = b;
      return at(p);
    });
    return `M${corners.join("L")}Z`;
  };
  return { outline, visible: FACES.filter((n) => dot(n, f) > 0.01) };
}

const icon = (body: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    {body}
  </svg>
);

/** How strong the top, the front and the side are. */
function cube(from: Vector, tones?: [number, number, number], { size = 5, persp = 0, edges = true } = {}) {
  const { outline, visible } = seen(from, size, persp);
  return visible.map((n) => (
    <path key={n.join()} d={outline(n)} stroke={edges ? undefined : "none"} fill={tones ? "currentColor" : "none"} fillOpacity={tones?.[n[2] ? 0 : n[1] ? 1 : 2]} />
  ));
}

/** The isometric cube with the face that will be looked at in the accent; one behind shows through, dashed. */
function face(normal: Vector) {
  const { outline, visible } = seen(ISO, 4.6);
  const behind = !visible.includes(normal);
  return (
    <>
      <path d={outline(normal)} stroke="none" style={{ fill: "var(--accent)" }} fillOpacity={behind ? 0.55 : 1} />
      {cube(ISO, undefined, { size: 4.6 })}
      {behind && <path d={outline(normal)} strokeWidth="0.8" strokeDasharray="1.5 1.8" />}
    </>
  );
}

/** Front to bottom show their face; the others, the cube as it will be seen. */
export const SIDE_ICONS = Object.fromEntries(
  (Object.keys(VIEWS) as Side[]).map((side, i) => [side, icon(i < 6 ? face(FACES[i]) : cube(VIEWS[side] as Vector, [0.55, 0.3, 0.12], { size: 4.6 }))]),
) as Record<Side, ReactNode>;

/** For a view that was turned by hand. */
export const VIEWS_ICON = icon(cube(ISO));

const SKEW: Vector = [-0.55, -1, 0.6];
const behind = <path d={BEHIND} strokeWidth="0.9" />;

export const PROJECTION_ICONS: Record<Projection, ReactNode> = {
  orthographic: icon(cube(SKEW)),
  perspective: icon(cube(SKEW, undefined, { size: 4.6, persp: 0.17 })),
};

export const STYLE_ICONS: Record<Style, ReactNode> = {
  edges: icon(cube(ISO, [0.75, 0.45, 0.2])),
  shaded: icon(cube(ISO, [0.85, 0.5, 0.25], { edges: false })),
  hidden: icon(<>{cube(ISO)}<path d={BEHIND} strokeWidth="0.9" strokeDasharray="1.4 1.6" /></>),
  translucent: icon(<><g style={{ color: "var(--accent)" }} stroke="none">{cube(ISO, [0.3, 0.3, 0.3], { edges: false })}</g>{cube(ISO)}{behind}</>),
};

export const ORBIT_ICONS: Record<Orbit, ReactNode> = {
  screen: icon(<path d="M4 8a6.5 6.5 0 0 1 12 0M16 4v4h-4M16 12a6.5 6.5 0 0 1-12 0M4 16v-4h4" />),
  upright: icon(<path d="M10 17V3M7.5 5.5 10 3l2.5 2.5M13 9c2.5.4 4 1.3 4 2.3 0 1.5-3 2.7-7 2.7s-7-1.2-7-2.7c0-1 1.5-1.9 4-2.3M5.5 7.5 7 9l-1.8 1.3" />),
};
