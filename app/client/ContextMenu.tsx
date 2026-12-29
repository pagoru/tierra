/** The app's own right-click menu, and the two questions that its items ask. One of each at a time. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

export type Item =
  | "-"
  | { heading: string }
  | { label: string; run?: () => void; sub?: Item[]; key?: string; disabled?: boolean; checked?: boolean; danger?: boolean };

type Menu = { x: number; y: number; items: Item[] };
type Question = { title: string; ok: string; value?: string; danger?: boolean; done: (answer: string | undefined) => void };

let state: { menu?: Menu; question?: Question } = {};
const listeners = new Set<() => void>();
const set = (next: typeof state) => {
  state = next;
  listeners.forEach((f) => f());
};

export function openMenu(at: { x: number; y: number }, items: Item[]) {
  set({ ...state, menu: { x: at.x, y: at.y, items } });
}
export const closeMenu = () => state.menu && set({ ...state, menu: undefined });

/** For `onContextMenu`. */
export const menuFor = (items: () => Item[]) => (e: React.MouseEvent) => {
  if (e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  e.stopPropagation();
  openMenu({ x: e.clientX, y: e.clientY }, items());
};

const ask = (question: Omit<Question, "done">) => new Promise<string | undefined>((done) => set({ question: { ...question, done } }));
/** A line of text, or nothing when it is left. */
export const askText = (title: string, value = "") => ask({ title, value, ok: "OK" });
export const askYes = async (title: string, ok: string) => (await ask({ title, ok, danger: true })) !== undefined;

/** Keeps the web view's own menu, with its Reload, away. Text keeps it, for Cut, Copy and Paste. */
export function quietWebview() {
  document.addEventListener("contextmenu", (e) => {
    const on = e.target as HTMLElement;
    const text = on.closest("input:not([type=checkbox]):not([type=color]), textarea, [contenteditable=true]");
    if (!text && !getSelection()?.toString()) e.preventDefault();
  });
}

function List({ items, x, y, beside }: Menu & { beside?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ i: number; x: number; y: number; left: number }>();
  // Kept inside the window. A submenu that does not fit goes to the other side.
  useLayoutEffect(() => {
    const el = box.current!;
    const left = beside !== undefined && x + el.offsetWidth > window.innerWidth ? beside - el.offsetWidth : Math.min(x, window.innerWidth - el.offsetWidth - 8);
    el.style.left = `${Math.max(8, left)}px`;
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8))}px`;
  });
  const sub = open && items[open.i];
  return (
    <>
      <div className="menu context" role="menu" ref={box}>
        {items.map((item, i) => {
          if (item === "-") return <div key={i} className="separator" />;
          if ("heading" in item) return <div key={i} className="heading">{item.heading}</div>;
          return (
            <button
              key={i}
              role="menuitem"
              className={item.danger ? "red" : ""}
              disabled={item.disabled}
              aria-haspopup={item.sub ? "menu" : undefined}
              onPointerEnter={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setOpen(item.sub ? { i, x: r.right + 2, y: r.top - 5, left: r.left - 2 } : undefined);
              }}
              onClick={(e) => {
                if (item.sub) {
                  const r = e.currentTarget.getBoundingClientRect();
                  return setOpen({ i, x: r.right + 2, y: r.top - 5, left: r.left - 2 });
                }
                closeMenu();
                item.run?.();
              }}
            >
              <span className="grow">{item.checked !== undefined && <span className="tick">{item.checked ? "✓" : ""}</span>}{item.label}</span>
              <span className="dim">{item.sub ? "▸" : item.key}</span>
            </button>
          );
        })}
      </div>
      {sub && typeof sub === "object" && "sub" in sub && sub.sub && <List key={open!.i} items={sub.sub} x={open!.x} y={open!.y} beside={open!.left} />}
    </>
  );
}

function Dialog({ question }: { question: Question }) {
  const [value, setValue] = useState(question.value ?? "");
  const done = (answer: string | undefined) => (set({ ...state, question: undefined }), question.done(answer));
  return (
    <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && done(undefined)} onKeyDown={(e) => (e.key === "Escape" && done(undefined), e.stopPropagation())}>
      <form className="card dialog" role="dialog" aria-modal aria-label={question.title} onSubmit={(e) => (e.preventDefault(), done(value))}>
        <h2>{question.title}</h2>
        {question.value !== undefined && <input autoFocus onFocus={(e) => e.target.select()} aria-label={question.title} spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)} />}
        <div className="row">
          <button className="primary" autoFocus={question.value === undefined}>{question.ok}</button>
          <button type="button" onClick={() => done(undefined)}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/** Drawn once, above everything. */
export function ContextMenu() {
  const { menu, question } = useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => state);
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => !(e.target as HTMLElement).closest?.(".menu.context") && closeMenu();
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      closeMenu();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", away, true);
    window.addEventListener("blur", closeMenu);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", away, true);
      window.removeEventListener("blur", closeMenu);
      window.removeEventListener("keydown", key, true);
    };
  }, [menu]);
  return (
    <>
      {menu && <List key={`${menu.x} ${menu.y}`} {...menu} />}
      {question && <Dialog question={question} />}
    </>
  );
}
