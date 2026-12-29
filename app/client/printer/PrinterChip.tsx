/** The printer in the header of a project: a small ring, and a preview while it is pointed at. */
import { useRef, useState } from "react";
import { Camera } from "./Camera";
import { Print3D } from "./Print3D";
import { headline, printing, TONES } from "./PrinterCard";
import { usePrinter, useToolpath, type Printer } from "./store";

function Peek({ printer }: { printer: Printer }) {
  const live = usePrinter(1000);
  const path = useToolpath(live);
  return (
    <>
      <div className="views">
        <Print3D small path={path.value} status={live.status} />
        <Camera small address={printer.address} />
      </div>
      <span className="dim">{headline(live)}</span>
    </>
  );
}

export function PrinterChip({ onOpen }: { onOpen: () => void }) {
  const printer = usePrinter();
  const [peek, setPeek] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (!printer.address) return null;
  const { status } = printer;
  const percent = Math.floor((status?.progress ?? 0) * 100);
  /** A moment of grace, so that passing over it or a gap does nothing. */
  const later = (on: boolean) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPeek(on), 200);
  };
  const open = () => (clearTimeout(timer.current), setPeek(false), onOpen());
  return (
    <span className="peek" onMouseEnter={() => later(true)} onMouseLeave={() => later(false)}>
      <button className="printerchip" aria-label={headline(printer)} onClick={open}>
        {printing(status) ? (
          <>
            <i className={`ring ${TONES[status!.state]}`} style={{ "--done": `${percent}%` } as React.CSSProperties} />
            {percent}%
          </>
        ) : (
          <i className={`led ${status ? TONES[status.state] : ""}`} />
        )}
      </button>
      {peek && (
        <div className="card pop" onClick={open}>
          <Peek printer={printer} />
        </div>
      )}
    </span>
  );
}
