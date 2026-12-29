/** A group of a tool bar: its last used tool, and a menu with all of them. */
import { useEffect, useState } from "react";

export const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export type Item = { id: string; name: string; icon: string; key?: string };

const read = (group: string) => {
  try {
    return localStorage.getItem(`tool:${group}`);
  } catch {
    return null;
  }
};

/** `id` names the group where the last tool is kept, `label` its menu, and `active` is the tool in use. */
export function ToolGroup({ id, label, items, active, pressed, onPick }: { id: string; label: string; items: Item[]; active?: string; pressed?: boolean; onPick: (tool: string) => void }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState(() => read(id));
  const used = items.find((t) => t.id === active)?.id;
  const remember = (tool: string) => {
    setLast(tool);
    try {
      localStorage.setItem(`tool:${id}`, tool);
    } catch {
      // Without storage, it lasts until the tool bar closes.
    }
  };
  // Keys and menus elsewhere also use tools.
  useEffect(() => {
    if (used) remember(used);
  }, [used]);
  const current = items.find((t) => t.id === (used ?? last)) ?? items[0];
  const pick = (tool: string) => {
    setOpen(false);
    remember(tool);
    onPick(tool);
  };
  return (
    <div className="tool" onMouseLeave={() => setOpen(false)}>
      <button title={current.key ? `${current.name} (${current.key})` : current.name} aria-label={current.name} aria-pressed={pressed ?? !!used} onClick={() => pick(current.id)}>{glyph(current.icon)}</button>
      {items.length > 1 && <button className="more" aria-label={`More ${label} tools`} aria-expanded={open} onClick={() => setOpen(!open)}><svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M1.5 3L4 5.5 6.5 3" /></svg></button>}
      {open && (
        <div className="menu" role="menu">
          {items.map((t) => (
            <button role="menuitem" key={t.id} className={t === current ? "on" : ""} onClick={() => pick(t.id)}>
              {glyph(t.icon)}<span className="grow">{t.name}</span><span className="dim">{t.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
