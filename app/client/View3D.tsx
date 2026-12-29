import { useEffect, useRef, useState } from "react";
import type { Motion, Plane } from "./api";
import { Overlay } from "./Overlay";
import { Viewport, type Lines, type Shown } from "./scene";
import { VIEWS, type Side } from "./view/camera";
import { ViewBar } from "./view/ViewBar";

/** Shift and 1 to 7 look from a side, as in Onshape. */
const SIDES = Object.keys(VIEWS).slice(0, 7) as Side[];
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

type Props = {
  shown: Shown[];
  onPick: (part: string | undefined) => void;
  /** Said at the bottom of the view, when there is something to say. */
  hint?: string;
  motion?: Motion;
  sketches?: Lines[];
  /** While set, the three planes are shown to pick one. */
  onPlane?: (plane: Plane) => void;
};

export function View3D({ shown, onPick, hint, motion, sketches, onPlane }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const cube = useRef<HTMLDivElement>(null);
  const view = useRef<Viewport>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;
  const plane = useRef(onPlane);
  plane.current = onPlane;
  const [failed, setFailed] = useState("");
  const [started, setStarted] = useState(false);
  useEffect(() => {
    try {
      view.current = new Viewport(box.current!, cube.current!, (part) => pick.current(part));
      setStarted(true);
    } catch (e) {
      setFailed(`The 3D view could not start: ${e instanceof Error ? e.message : e}`);
    }
    return () => {
      view.current?.close();
      view.current = undefined;
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.altKey || e.metaKey || at.closest("input, textarea, select, [contenteditable], [role=menu]") || document.querySelector("[aria-modal]")) return;
      const side = e.shiftKey && !e.ctrlKey ? SIDES[Number(/^Digit([1-7])$/.exec(e.code)?.[1]) - 1] : undefined;
      const arrow = ARROWS[e.key];
      if (side) view.current?.look(side);
      else if (arrow) {
        // 15 degrees, 90 with Shift, 5 with Ctrl.
        const step = ((e.shiftKey ? 90 : e.ctrlKey ? 5 : 15) * Math.PI) / 180;
        view.current?.rotate(arrow[0] * step, arrow[1] * step);
      } else if (e.key === "f" && !e.ctrlKey) view.current?.fit();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => view.current?.show(shown), [shown]);
  useEffect(() => view.current?.drawings(sketches ?? []), [sketches, started]);
  const picking = !!onPlane;
  useEffect(() => view.current?.planes(picking ? (p) => plane.current?.(p) : undefined), [picking, started]);
  useEffect(() => {
    if (!motion) return;
    view.current?.play(motion);
    return () => view.current?.stop();
  }, [motion, shown]);
  return (
    <div className="view card">
      <div className="canvas" ref={box} />
      <Overlay viewport={view.current} part={shown.find((s) => s.on)?.view.id ?? null} />
      <div className="over cube">
        <div ref={cube} />
        <button title="Isometric view" aria-label="Isometric view" onClick={() => view.current?.look("isometric")}>⌂</button>
      </div>
      <ViewBar
        onSide={(side) => view.current?.look(side)}
        onChange={(changed) => (changed === "style" ? view.current?.restyle() : changed === "orbit" ? view.current?.straighten() : view.current?.refresh())}
        onFit={() => view.current?.fit()}
      />
      {(failed || hint) && <div className="over bottom">{failed || hint}</div>}
    </div>
  );
}
