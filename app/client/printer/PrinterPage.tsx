/** Over whatever is open, which stays as it was underneath. */
import { useEffect } from "react";
import { icons } from "../icons";
import { useUnits } from "../units";
import { Camera } from "./Camera";
import { Print3D } from "./Print3D";
import { PrinterCard, printing } from "./PrinterCard";
import { usePrinter, useToolpath } from "./store";

type Props = { from: string; onBack: () => void; onSetup: () => void; onError: (why: string) => void };

export function PrinterPage({ from, onBack, onSetup, onError }: Props) {
  const printer = usePrinter(500);
  const path = useToolpath(printer);
  const u = useUnits();
  const { status, address } = printer;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector(".shade") && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);
  const busy = printing(status);
  const facts = [
    ["Printer", "Prusa MINI+"],
    ["Address", address || "-"],
    ["Firmware", "Klipper"],
    ["Bed", "180 × 180 × 180 mm"],
    ["Z height", busy ? `${u.show(String(Math.round(status!.position[2] * 100) / 100))} ${u.unit}` : "-"],
    ["Speed", status ? `${Math.round(status.speed)}%` : "-"],
    ["Flow", status ? `${Math.round(status.flow)}%` : "-"],
  ];
  return (
    <div className="printerpage" role="dialog" aria-modal="true" aria-label="Printer">
      <div className="row">
        <button autoFocus onClick={onBack}>{icons.back}{from}</button>
        <span className="grow" />
        <button onClick={onSetup}>Edit printer</button>
      </div>
      <PrinterCard printer={printer} onSetup={onSetup} onError={onError} />
      {address && (
        <div className="views">
          <Print3D path={path.value} status={status} note={path.error ?? (busy && !path.value ? "Reading the print file…" : undefined)} />
          <Camera address={address} />
        </div>
      )}
      <div className="card facts">
        {facts.map(([name, value]) => <span className="temp" key={name}><span className="dim">{name}</span><span>{value}</span></span>)}
      </div>
    </div>
  );
}
