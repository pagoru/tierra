import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Motion } from "./api";
import { Overlay } from "./Overlay";
import { useSettings } from "./settings/store";
import { Viewport, type Hit, type Lines, type Picking, type Shown } from "./scene";
import { prefs, VIEWS, type Side } from "./view/camera";
import type { Drawn } from "./view/marks";
import { Dimensions } from "./view/Dimensions";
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
  images?: Parameters<Viewport["images"]>[0];
  /** With it, the view has a button for dimensions; these are the sketches whose own are shown. */
  dimensioned?: Drawn[];
  /** Regions, faces and planes to point at. */
  picking?: Picking;
  /** Drawn over the view. */
  over?: (viewport: Viewport) => ReactNode;
  /** Set to the view while it is there. */
  control?: React.RefObject<Viewport | undefined>;
  /** A right click that did not pan. */
  onMenu?: (hit: Hit | undefined, at: { x: number; y: number }, viewport: Viewport) => void;
};

export function View3D({ shown, onPick, hint, motion, sketches, images, dimensioned, picking, over, onMenu, control }: Props) {
  const menu = useRef(onMenu);
  menu.current = onMenu;
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const cube = useRef<HTMLDivElement>(null);
  const view = useRef<Viewport>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;
  const label = useRef(picking?.label);
  label.current = picking?.label;
  const [, redraw] = useState(0);
  const [tip, setTip] = useState<{ text: string; at: [number, number] }>();
  const [failed, setFailed] = useState("");
  const [started, setStarted] = useState(false);
  const [head, setHead] = useState(0);
  useEffect(() => {
    try {
      view.current = new Viewport(box.current!, cube.current!, (part) => pick.current(part));
      view.current.onHover = (hit, at) => {
        const text = hit && label.current?.(hit);
        setTip(text ? { text, at } : undefined);
      };
      view.current.onMenu = (hit, at) => menu.current?.(hit, at, view.current!);
      if (control) control.current = view.current;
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
  // The view fills the window: what lies on it starts below the bars, where its row starts.
  useLayoutEffect(() => {
    const at = root.current!, row = at.parentElement!;
    const measure = () => {
      const tall = Math.max(0, row.getBoundingClientRect().top - at.getBoundingClientRect().top);
      at.style.setProperty("--head", `${tall}px`);
      setHead(tall);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(row);
    measure();
    return () => watch.disconnect();
  }, []);
  const { used } = useSettings();
  const accent = used["appearance.accent"];
  const tilt = used["appearance.tilt"], size = used["appearance.tiltSize"] / 100, blur = used["appearance.tiltBlur"];
  useEffect(() => view.current?.soften(tilt ? { head, size, blur } : undefined), [head, tilt, size, blur, started]);
  useEffect(() => view.current?.restyle(), [accent]);
  useEffect(() => view.current?.show(shown), [shown]);
  useEffect(() => view.current?.drawings(sketches ?? []), [sketches, started]);
  useEffect(() => view.current?.picking(picking), [picking, started]);
  useEffect(() => view.current?.images(images ?? []), [images, started]);
  const planes = !!picking?.planes;
  useEffect(() => view.current?.planes(planes), [planes, started]);
  useEffect(() => {
    if (!motion) return;
    view.current?.play(motion);
    return () => view.current?.stop();
  }, [motion, shown]);
  return (
    <div className="view view3d card" ref={root} data-tilt={tilt || undefined} style={{ "--reach": `${size * 100}%`, "--soft": `${blur}px` } as CSSProperties}>
      <div className="canvas" ref={box} />
      {dimensioned && prefs.dimensions && view.current && <Dimensions viewport={view.current} shown={shown} sketches={dimensioned} />}
      <Overlay viewport={view.current} part={shown.find((s) => s.on)?.view.id ?? null} sizes={!dimensioned || prefs.dimensions} />
      <div className="over cube">
        <div ref={cube} />
      </div>
      {view.current && over?.(view.current)}
      {tip && <div className="tip" style={{ left: tip.at[0] + 14, top: tip.at[1] + 16 }}>{tip.text}</div>}
      <ViewBar
        viewport={view.current}
        onSide={(side) => view.current?.look(side)}
        onChange={(changed) => (changed === "style" ? view.current?.restyle() : changed === "orbit" ? view.current?.straighten() : view.current?.refresh())}
        onFit={() => view.current?.fit()}
        onDimensions={dimensioned && (() => redraw((n) => n + 1))}
      />
      {(failed || hint) && <div className="over bottom">{failed || hint}</div>}
    </div>
  );
}
