/** Small pieces that every screen uses. */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useUnits } from "./units";

/** The same name always gives the same color (FNV-1a), like Brisa's project badges. */
function hue(name: string) {
  let value = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) value = Math.imul(value ^ name.charCodeAt(i), 0x01000193);
  return (value >>> 0) % 360;
}

export function Badge({ name }: { name: string }) {
  const h = hue(name);
  const first = name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?";
  return (
    <span className="badge" style={{ background: `linear-gradient(135deg, oklch(0.6 0.14 ${h}), oklch(0.6 0.14 ${h + 35}))` }}>
      {first.toUpperCase()}
    </span>
  );
}

/** A button with a list under it. Closes on Escape, on a click outside and after a choice. */
export function Dropdown({ label, title, right, children }: { label: ReactNode; title: string; right?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="dropdown" ref={box}>
      <button className={open ? "open" : ""} title={title} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && <div className={right ? "menu right" : "menu"} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

type FieldProps = { label: string; value: string; onCommit: (value: string) => void; unit?: string; wide?: boolean };

/** A field for a length: shown and typed in the chosen unit, saved in mm. */
export function Length({ value, onCommit, ...rest }: Omit<FieldProps, "unit">) {
  const u = useUnits();
  return <Field {...rest} unit={u.unit} value={u.show(value)} onCommit={(text) => onCommit(u.read(text))} />;
}

/** A field for the size of a circle, given and returned as its diameter. */
export function Diameter({ value, onCommit }: { value: string; onCommit: (diameter: string) => void }) {
  const u = useUnits();
  const circle = u.circle(value);
  return <Field label={circle.label} unit={u.unit} value={circle.value} onCommit={(text) => onCommit(circle.save(text))} />;
}

/** Typed text that counts on Enter or when the field is left. Escape takes it back. */
export function Field({ label, value, onCommit, unit, wide }: FieldProps) {
  const [draft, setDraft] = useState(value);
  const cancel = useRef(false);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (cancel.current || draft.trim() === value) setDraft(value);
    else {
      onCommit(draft.trim());
      // If it is refused, the old value stays. If not, the new one arrives as `value`.
      setDraft(value);
    }
    cancel.current = false;
  };
  return (
    <label className={wide ? "field wide" : "field"}>
      <span>{label}</span>
      <span className="input">
        <input
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel.current = true;
            if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
            e.stopPropagation();
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
    </label>
  );
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

export const when = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

export const number = (value: number, digits = 2) => value.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Whether the left panel is hidden. It holds for every tab while the app is open. */
let hidden = false;
const watching = new Set<() => void>();
const toggleBrowser = () => {
  hidden = !hidden;
  watching.forEach((tell) => tell());
};

/** The left panel of a tab. It hides with its button or `[`. */
export function Browser({ title, children }: { title: string; children: ReactNode }) {
  const off = useSyncExternalStore((tell) => (watching.add(tell), () => void watching.delete(tell)), () => hidden);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.key !== "[" || e.ctrlKey || e.metaKey || at.closest("input, textarea, select, [contenteditable]") || document.querySelector("[aria-modal]")) return;
      toggleBrowser();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (off) return <button className="browser-show" title={`Show ${title.toLowerCase()} ([)`} aria-label={`Show ${title.toLowerCase()}`} onClick={toggleBrowser}>›</button>;
  return (
    <aside className="side card">
      <div className="browser-head">
        <button title={`Hide ${title.toLowerCase()} ([)`} aria-label={`Hide ${title.toLowerCase()}`} onClick={toggleBrowser}>‹</button>
        <h2>{title}</h2>
      </div>
      {children}
    </aside>
  );
}
