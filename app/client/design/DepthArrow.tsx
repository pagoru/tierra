/** The arrow of the depth, on the model: drag it, or type in the box beside it. */
import { useEffect, useReducer, useRef, useState, type PointerEvent as Pointer } from "react";
import type { Point } from "../api";
import type { Viewport } from "../scene";
import { useUnits } from "../units";

type Props = {
  viewport: Viewport;
  at: Point;
  way: Point;
  /** In mm; against `way` below zero. */
  depth: number;
  /** Through all: there is no depth to set. */
  fixed: boolean;
  text: string;
  onDrag: (depth: number) => void;
  onType: (text: string) => void;
  onAccept: () => void;
  onCancel: () => void;
};

export function DepthArrow({ viewport, at, way, depth, fixed, text, onDrag, onType, onAccept, onCancel }: Props) {
  const u = useUnits();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => viewport.drawn(redraw), [viewport]);
  const [draft, setDraft] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const drag = useRef<{ x: number; y: number; depth: number }>(undefined);

  const along = (mm: number) => at.map((v, i) => v + way[i] * mm) as Point;
  const from = viewport.project(at), to = viewport.project(along(depth)), one = viewport.project(along(10));
  if (!from || !to || !one) return null;

  const move = (e: Pointer) => {
    const start = drag.current;
    // Pixels of 10 mm along the arrow. Seen end on, there is nothing to drag along.
    const x = one[0] - from[0], y = one[1] - from[1], long = x * x + y * y;
    if (!start || long < 4) return;
    const mm = start.depth + (((e.clientX - start.x) * x + (e.clientY - start.y) * y) / long) * 10;
    const step = e.ctrlKey ? 0.1 : u.snap;
    onDrag(Math.round(Math.round(mm / step) * step * 1e4) / 1e4);
  };

  return (
    <>
      {!fixed && (
        <svg className="arrow">
          <line className="rim" x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
          <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
          <circle
            aria-label="Drag depth"
            cx={to[0]}
            cy={to[1]}
            r={8}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, depth };
              setDraft(undefined);
            }}
            onPointerMove={move}
            onPointerUp={() => (drag.current = undefined)}
          />
        </svg>
      )}
      <div className="values setting" style={{ left: to[0] + 18, top: to[1] + 10 }}>
        {fixed ? (
          <span>Through all</span>
        ) : (
          <label>
            <input
              ref={input}
              aria-label="Depth on the model"
              spellCheck={false}
              autoComplete="off"
              value={draft ?? u.show(text)}
              onChange={(e) => {
                setDraft(e.target.value);
                if (e.target.value.trim()) onType(u.read(e.target.value));
              }}
              onBlur={() => setDraft(undefined)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onAccept();
                if (e.key === "Escape") onCancel();
                e.stopPropagation();
              }}
            />
            <span>{u.unit}</span>
          </label>
        )}
        <button className="ok" title="Accept (Enter)" aria-label="Accept extrude" onClick={onAccept}>✓</button>
        <button title="Cancel (Esc)" aria-label="Cancel extrude" onClick={onCancel}>✕</button>
      </div>
    </>
  );
}
