/** Search everywhere, like Brisa's: the magnifier or Shift twice. */
import { useEffect, useRef, useState } from "react";
import { icons } from "./icons";

export type Item = { kind: string; name: string; detail?: string; run: () => void };
const TABS = ["All", "Projects", "Parts", "Actions", "Settings"];

/** Two taps of Shift alone: another key or a click in between cancels. */
export function useDoubleShift(open: () => void) {
  const run = useRef(open);
  run.current = open;
  useEffect(() => {
    let last = 0;
    let alone = false;
    const down = (e: KeyboardEvent) => {
      alone = e.key === "Shift" && !e.ctrlKey && !e.altKey && !e.metaKey;
      if (!alone) last = 0;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== "Shift" || !alone) return;
      const now = Date.now();
      if (now - last < 400) run.current();
      last = now - last < 400 ? 0 : now;
    };
    const cancel = () => void ((last = 0), (alone = false));
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("mousedown", cancel);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("mousedown", cancel);
    };
  }, []);
}

/** The letters in order, not always next to each other. Lower is better, -1 is no match. */
function score(query: string, text: string) {
  const [q, t] = [query.toLowerCase(), text.toLowerCase()];
  const whole = t.indexOf(q);
  if (whole >= 0) return whole;
  let at = -1;
  let gaps = 0;
  for (const letter of q) {
    const next = t.indexOf(letter, at + 1);
    if (next < 0) return -1;
    gaps += next - at - 1;
    at = next;
  }
  return 100 + gaps;
}

export function Search({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("All");
  const [at, setAt] = useState(0);
  const found = items
    .filter((it) => tab === "All" || it.kind === tab)
    .map((it) => ({ it, s: query ? score(query, it.name) : 0 }))
    .filter((f) => f.s >= 0)
    .sort((a, b) => a.s - b.s)
    .map((f) => f.it)
    .slice(0, 50);
  const chosen = Math.min(at, found.length - 1);
  const pick = (it?: Item) => it && (onClose(), it.run());
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => void list.current?.children[chosen]?.scrollIntoView({ block: "nearest" }), [chosen]);
  return (
    <div className="search-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="search" role="dialog" aria-modal="true" aria-label="Search everywhere">
        <div className="row">
          {TABS.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => (setTab(t), setAt(0))}>{t}</button>)}
        </div>
        <label>
          {icons.search}
          <input
            autoFocus
            aria-label="Search"
            placeholder="Projects, parts, actions and settings"
            spellCheck={false}
            value={query}
            onChange={(e) => (setQuery(e.target.value), setAt(0))}
            onKeyDown={(e) => {
              const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
              if (step) setAt((chosen + step + found.length) % Math.max(1, found.length));
              else if (e.key === "Enter") pick(found[chosen]);
              else if (e.key === "Escape") onClose();
              else if (e.key === "Tab") (setTab(TABS[(TABS.indexOf(tab) + (e.shiftKey ? TABS.length - 1 : 1)) % TABS.length]), setAt(0));
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
        </label>
        <div className="found" ref={list}>
          {found.map((it, i) => (
            <button key={`${it.kind} ${it.name} ${i}`} className={i === chosen ? "on" : ""} onClick={() => pick(it)}>
              <span>{it.name}</span>
              <span className="dim grow cut">{it.detail}</span>
              <span className="dim">{it.kind}</span>
            </button>
          ))}
          {!found.length && <p className="dim">Nothing matches.</p>}
        </div>
      </div>
    </div>
  );
}
