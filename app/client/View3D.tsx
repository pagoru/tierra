import { useEffect, useRef, useState } from "react";
import type { Motion } from "./api";
import { Overlay } from "./Overlay";
import { Viewport, type Shown, type Side } from "./scene";

const SIDES: [Side, string][] = [["iso", "Iso"], ["top", "Top"], ["front", "Front"], ["right", "Right"]];

type Props = { shown: Shown[]; onPick: (part: string | undefined) => void; hint: string; motion?: Motion };

export function View3D({ shown, onPick, hint, motion }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<Viewport>(undefined);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [failed, setFailed] = useState("");
  const [, setStarted] = useState(false);
  useEffect(() => {
    try {
      view.current = new Viewport(box.current!, (part) => pick.current(part));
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
  useEffect(() => {
    if (!motion) return;
    view.current?.play(motion);
    return () => view.current?.stop();
  }, [motion, shown]);
  return (
    <div className="view card">
      <div className="canvas" ref={box} />
      <Overlay viewport={view.current} part={shown.find((s) => s.on)?.view.id ?? null} />
      <div className="over top">
        {SIDES.map(([side, name]) => <button key={side} onClick={() => view.current?.look(side)}>{name}</button>)}
      </div>
      <div className="over bottom">{failed || hint}</div>
    </div>
  );
}
