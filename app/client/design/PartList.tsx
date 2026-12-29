/** The parts list: folders, picking several, and dragging lines around. */
import { useRef, useState } from "react";
import type { Document, Node, Part, View } from "../api";
import { menuFor, openMenu, type Item } from "../ContextMenu";
import { icons } from "../icons";
import { dropped, idOf, outlineOf, partsIn, rows } from "./outline";

type Props = {
  document: Document;
  views: View[];
  /** The picked lines: part and folder ids. */
  picked: string[];
  pick: (ids: string[]) => void;
  hidden: Set<string>;
  show: (ids: string[], on: boolean) => void;
  arrange: (outline: Node[]) => void;
  newFolder: () => void;
  /** Takes a plain click on a part for something else, like a field of a dialog. */
  take?: (part: string) => void;
  partMenu: (part: Part, at: { x: number; y: number }) => void;
  groupMenu: (ids: string[]) => Item[];
};

export function PartList({ document, views, picked, pick, hidden, show, arrange, newFolder, take, partMenu, groupMenu }: Props) {
  const [closed, setClosed] = useState(new Set<string>());
  const [over, setOver] = useState<string>();
  const anchor = useRef<string>(undefined);
  const dragged = useRef<string[]>(undefined);
  const outline = outlineOf(document);
  // Parts of a closed composite are only reached through it.
  const sealed = new Set(document.composites?.filter((c) => c.closed).flatMap((c) => c.parts));

  const click = (id: string, e: React.MouseEvent) => {
    const order = rows(outline, closed);
    if (e.shiftKey && anchor.current && order.includes(anchor.current)) {
      const [a, b] = [order.indexOf(anchor.current), order.indexOf(id)].sort((x, y) => x - y);
      return pick(order.slice(a, b + 1));
    }
    anchor.current = id;
    if (e.ctrlKey || e.metaKey) return pick(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
    if (take && document.parts.some((p) => p.id === id)) return take(id);
    pick([id]);
  };

  const drag = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      dragged.current = picked.includes(id) ? picked : [id];
      e.dataTransfer.setData("text/plain", id);
    },
    onDragEnd: () => ((dragged.current = undefined), setOver(undefined)),
  });
  /** `on` is the line under the pointer, or nothing for the space below them. */
  const target = (on?: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragged.current) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(on ?? "");
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const next = dragged.current && dropped(outline, dragged.current, on);
      dragged.current = undefined;
      setOver(undefined);
      if (next) arrange(next);
    },
  });

  const line = (node: Node, depth: number): React.ReactNode => {
    const id = idOf(node);
    const folder = typeof node === "string" ? undefined : node;
    const part = folder ? undefined : document.parts.find((p) => p.id === id);
    if (!folder && (!part || sealed.has(id))) return null;
    const held = partsIn(node);
    const off = !!held.length && held.every((p) => hidden.has(p));
    const failed = part && views.find((v) => v.id === id)?.failure;
    const open = !closed.has(id);
    const name = folder?.name ?? part!.name;
    return (
      <div key={id}>
        <div
          className={["item", picked.includes(id) && "on", over === id && "drop"].filter(Boolean).join(" ")}
          style={{ paddingLeft: depth * 16 }}
          {...drag(id)}
          {...target(id)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (part && !(picked.length > 1 && picked.includes(id))) return partMenu(part, { x: e.clientX, y: e.clientY });
            const ids = picked.includes(id) ? picked : [id];
            pick(ids);
            openMenu({ x: e.clientX, y: e.clientY }, groupMenu(ids));
          }}
        >
          {folder ? (
            <button className="twist" title={open ? "Collapse" : "Expand"} aria-label={`${open ? "Collapse" : "Expand"} ${name}`} onClick={() => setClosed((all) => new Set(open ? [...all, id] : [...all].filter((c) => c !== id)))}>
              {open ? icons.down : icons.right}
            </button>
          ) : (
            <span className="twist" />
          )}
          <button className="grow" title={failed?.why} onClick={(e) => click(id, e)}>
            {part ? <span className="swatch" style={{ background: part.color }} /> : icons.folder}
            <span className={off ? "cut off" : "cut"}>{name}</span>
            {folder && <span className="dim">{held.length}</span>}
            {failed && <span className="bad">Error</span>}
          </button>
          <button title={off ? "Show" : "Hide"} aria-label={`${off ? "Show" : "Hide"} ${name}`} onClick={() => show(held, off)}>
            {off ? icons.eyeOff : icons.eye}
          </button>
        </div>
        {folder && open && folder.items.map((n) => line(n, depth + 1))}
      </div>
    );
  };

  return (
    <div
      className={over === "" ? "parts drop" : "parts"}
      {...target()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as globalThis.Node) && setOver(undefined)}
      onContextMenu={menuFor(() => [
        { label: "New folder…", run: newFolder },
        { label: "Show all parts", run: () => show(document.parts.map((p) => p.id), true) },
      ])}
    >
      <div className="row next">
        <h2 className="grow">Parts</h2>
        <button title={picked.length ? "Add selection to folder" : "New folder"} aria-label="New folder" onClick={newFolder}>{icons.folder}</button>
      </div>
      {outline.map((n) => line(n, 0))}
      {!document.parts.length && <p className="dim">Extrude a sketch to get a part.</p>}
    </div>
  );
}
