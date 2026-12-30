/** What the scripts' views draw on the 3D view: panels in the corners, and labels, sizes and buttons on points. */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, type Point, type ScriptAction, type ScriptView, type ViewItem, type Views } from "./api";
import type { Viewport } from "./scene";
import { useUnits } from "./units";

export type Ask = { action: ScriptAction; run: (values: Record<string, string>) => Promise<boolean> };

export type ScriptViews = {
  id: string;
  hash: string;
  tab: string;
  /** By file. Kept while the app is open. */
  states: Record<string, unknown>;
  hidden: Set<string>;
  send: (view: ScriptView, path: number[], value: string, values: Record<string, string>, part: string | null) => Promise<boolean>;
  ask: (ask: Ask) => void;
  /** Adds a feature script to a part, or changes step `index`. */
  feature: (part: string, index: number | null, file: string, values: Record<string, string>) => Promise<boolean>;
  onError: (why: string) => void;
};

export const ViewsContext = createContext<ScriptViews | undefined>(undefined);

const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

export function Overlay({ viewport, part, sizes }: { viewport: Viewport | undefined; part: string | null; sizes: boolean }) {
  const u = useUnits();
  const context = useContext(ViewsContext);
  const [views, setViews] = useState<Views>();
  const anchors = useRef<HTMLDivElement>(null);
  const { id, hash, tab, states, onError } = context ?? {};

  useEffect(() => {
    if (!id) return;
    let old = false;
    void api.scriptViews(id, tab!, part, states!).then((v) => !old && setViews(v), (e) => onError!(String(e)));
    return () => void (old = true);
  }, [id, hash, tab, part, states, onError]);

  const shown = views?.views.filter((v) => !context?.hidden.has(v.file)) ?? [];
  const items = shown.flatMap((view) => view.items.map((item, i) => ({ view, item, i, key: `${view.file} ${i}` }))).filter(({ item }) => sizes || item.kind !== "dimension");

  // Anchored pieces follow their point each time the view is drawn.
  useEffect(() => {
    if (!viewport) return;
    const place = () => {
      for (const el of anchors.current?.querySelectorAll<HTMLElement>("[data-at]") ?? []) {
        const at = viewport.project(JSON.parse(el.dataset.at!) as Point);
        el.style.display = at ? "" : "none";
        if (at) el.style.filter = viewport.softness(at[1]) > 0.05 ? `blur(${viewport.softness(at[1])}px)` : "";
        if (at) el.style.transform = `translate(-50%, -50%) translate(${at[0]}px, ${at[1]}px)`;
      }
    };
    const stop = viewport.drawn(place);
    viewport.lines(items.flatMap(({ item }) => (item.kind === "dimension" ? [item.from, item.to] : [])));
    place();
    return () => {
      stop();
      viewport.lines([]);
    };
  });

  if (!context) return null;
  const run = (view: ScriptView, action: ScriptAction) => {
    const go = (values: Record<string, string>) => context.send(view, action.path, "", values, part);
    if (action.params.length) context.ask({ action, run: go });
    else void go({});
  };
  const control = (view: ScriptView, item: ViewItem, key: number) => {
    switch (item.kind) {
      case "text":
        return <p key={key}>{item.text}</p>;
      case "action":
        return (
          <button key={key} disabled={!item.enabled} onClick={() => run(view, item)}>
            {item.name}{item.params.length > 0 && "…"}
          </button>
        );
      case "toggle":
        return (
          <label key={key} className="check">
            <input type="checkbox" checked={item.value} onChange={(e) => void context.send(view, item.path, String(e.target.checked), {}, part)} />
            {item.label}
          </label>
        );
      case "slider":
        return <Slider key={key} item={item} onCommit={(value) => void context.send(view, item.path, value, {}, part)} />;
    }
  };

  return (
    <>
      <div className="anchors" ref={anchors}>
        {items.map(({ view, item, i, key }) => {
          if (item.kind === "label") return <span key={key} className="anchored" data-at={JSON.stringify(item.at)}>{item.text}</span>;
          if (item.kind === "dimension") {
            const middle = item.from.map((n, axis) => (n + item.to[axis]) / 2);
            return <span key={key} className="anchored size" data-at={JSON.stringify(middle)}>{u.label(item.text)}</span>;
          }
          if (item.kind === "pin") {
            return (
              <button key={key} className="anchored pin" data-at={JSON.stringify(item.at)} disabled={!item.action.enabled} onClick={() => run(view, { ...item.action, path: [i] })}>
                {item.action.name}
              </button>
            );
          }
          return null;
        })}
      </div>
      {CORNERS.map((corner) => (
        <div key={corner} className={`corner ${corner}`}>
          {items.map(({ view, item, key }) =>
            item.kind === "panel" && (CORNERS.includes(item.corner) ? item.corner : "bottom-right") === corner ? (
              <div key={key} className="card panel" role="group" aria-label={item.title || view.name}>
                {item.title && <h2>{item.title}</h2>}
                {item.items.map((inner, j) => control(view, inner, j))}
              </div>
            ) : null,
          )}
          {corner === "bottom-right" && views?.errors.map((e) => <p key={e.file} className="card panel bad">{e.why.startsWith(e.file) ? e.why : `${e.file}: ${e.why}`}</p>)}
        </div>
      ))}
    </>
  );
}

/** Only the value where it is let go counts, so that a drag is one change. */
function Slider({ item, onCommit }: { item: Extract<ViewItem, { kind: "slider" }>; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(item.value);
  useEffect(() => setDraft(item.value), [item.value]);
  const commit = () => draft !== item.value && onCommit(String(draft));
  return (
    <label className="field">
      <span>{item.label} {Math.round(draft * 100) / 100}</span>
      <input type="range" min={item.min} max={item.max} step="any" value={draft} onChange={(e) => setDraft(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} />
    </label>
  );
}
