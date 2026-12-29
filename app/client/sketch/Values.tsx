/** The boxes on the plane: numbers only, the text cursor in the first one, and a way to confirm. */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useUnits } from "../units";
import type { Field, Locked } from "./draw";

type Props = {
  fields: Field[];
  /** What was typed. Other fields follow the pointer. */
  typed: Locked;
  at: [number, number];
  /** Show confirm and cancel: something was set. */
  setting: boolean;
  onType: (k: string, text: string) => void;
  onOk: () => void;
  onCancel: () => void;
  children?: ReactNode;
};

export function Values({ fields, typed, at, setting, onType, onOk, onCancel, children }: Props) {
  const u = useUnits();
  const box = useRef<HTMLDivElement>(null);
  const keys = fields.map((f) => f.k).join();

  useLayoutEffect(() => {
    const el = box.current!, active = document.activeElement;
    if (el.contains(active)) return;
    // Never taken from a field elsewhere.
    if (active instanceof HTMLInputElement && active.type !== "checkbox") return;
    el.querySelector("input")?.focus({ preventScroll: true });
  }, [keys]);
  useLayoutEffect(() => {
    // A live value keeps the caret at its end.
    const i = document.activeElement;
    if (i instanceof HTMLInputElement && box.current!.contains(i) && !(i.dataset.k! in typed)) i.setSelectionRange(i.value.length, i.value.length);
  });
  // Kept inside the view.
  useLayoutEffect(() => {
    const el = box.current!, view = el.parentElement!;
    el.style.left = `${Math.max(24, Math.min(at[0], view.clientWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(24, Math.min(at[1], view.clientHeight - el.offsetHeight - 40))}px`;
  });

  return (
    <div ref={box} className={setting ? "values setting" : "values"}>
      {fields.map((f) => (
        <label key={f.k} title={f.label}>
          {(f.k === "x" || f.k === "y") && <span>{f.label}</span>}
          <input data-k={f.k} aria-label={f.label} autoComplete="off" spellCheck={false} className={f.k in typed ? "set" : ""} value={typed[f.k] ?? (f.unit === "mm" ? u.show(String(f.v)) : String(f.v))} onChange={(e) => onType(f.k, e.target.value)} />
          <span>{f.unit === "mm" ? u.unit : f.unit}</span>
        </label>
      ))}
      <button className="ok" title="Confirm (Enter)" aria-label="Confirm" onClick={onOk}>✓</button>
      <button title="Cancel (Esc)" aria-label="Cancel values" onClick={onCancel}>✕</button>
      {children}
    </div>
  );
}
