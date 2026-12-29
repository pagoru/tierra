import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Motion } from "./api";
import { Overlay } from "./Overlay";
import { Viewport, type Lines, type Picking, type Shown, type Side } from "./scene";

const SIDES: [Side, string][] = [["iso", "Iso"], ["top", "Top"], ["front", "Front"], ["right", "Right"]];

type Props = {
  shown: Shown[];
  onPick: (part: string | undefined) => void;
  hint: string;
  motion?: Motion;
  sketches?: Lines[];
  /** Regions, faces and planes to point at. */
  picking?: Picking;
  /** Drawn over the view. */
  over?: (viewport: Viewport) => ReactNode;
};

export function View3D({ shown, onPick, hint, motion, sketches, picking, over }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<Viewport>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;
  const label = useRef(picking?.label);
  label.current = picking?.label;
  const [tip, setTip] = useState<{ text: string; at: [number, number] }>();
  const [failed, setFailed] = useState("");
  const [started, setStarted] = useState(false);
  useEffect(() => {
    try {
      view.current = new Viewport(box.current!, (part) => pick.current(part));
      view.current.onHover = (hit, at) => {
        const text = hit && label.current?.(hit);
        setTip(text ? { text, at } : undefined);
      };
      setStarted(true);
    } catch (e) {
      setFailed(`The 3D view could not start: ${e instanceof Error ? e.message : e}`);
    }
    return () => {
      view.current?.close();
      view.current = undefined;
    };
  }, []);
  useEffect(() => view.current?.show(shown), [shown]);
  useEffect(() => view.current?.drawings(sketches ?? []), [sketches, started]);
  useEffect(() => view.current?.picking(picking), [picking, started]);
  const planes = !!picking?.planes;
  useEffect(() => view.current?.planes(planes), [planes, started]);
  useEffect(() => {
    if (!motion) return;
    view.current?.play(motion);
    return () => view.current?.stop();
  }, [motion, shown]);
  return (
    <div className="view card">
      <div className="canvas" ref={box} />
      <Overlay viewport={view.current} part={shown.find((s) => s.on)?.view.id ?? null} />
      {view.current && over?.(view.current)}
      {tip && <div className="tip" style={{ left: tip.at[0] + 14, top: tip.at[1] + 16 }}>{tip.text}</div>}
      <div className="over top">
        {SIDES.map(([side, name]) => <button key={side} onClick={() => view.current?.look(side)}>{name}</button>)}
      </div>
      <div className="over bottom">{failed || hint}</div>
    </div>
  );
}
