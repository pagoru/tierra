/** The parts list with its folders. Every change gives a new list. */
import type { Document, Node } from "../api";

export type Folder = Exclude<Node, string>;
export const idOf = (n: Node) => (typeof n === "string" ? n : n.id);
export const partsIn = (n: Node): string[] => (typeof n === "string" ? [n] : n.items.flatMap(partsIn));

/** The stored list, with the parts that it leaves out at the end. */
export function outlineOf(document: Document): Node[] {
  const stored = document.outline ?? [];
  const listed = new Set(stored.flatMap(partsIn));
  return [...stored, ...document.parts.map((p) => p.id).filter((id) => !listed.has(id))];
}

export function find(list: Node[], id: string, parent?: Folder): { node: Node; parent?: Folder } | undefined {
  for (const node of list) {
    if (idOf(node) === id) return { node, parent };
    const inside = typeof node === "string" ? undefined : find(node.items, id, node);
    if (inside) return inside;
  }
}

/** The part ids that picked lines stand for, a folder counting as all of its parts. */
export const chosenParts = (list: Node[], picked: string[]) => [...new Set(picked.flatMap((id) => {
  const found = find(list, id);
  return found ? partsIn(found.node) : [];
}))];

/** The picked lines that are not inside another picked folder, in list order. */
export const tops = (list: Node[], picked: string[]): Node[] =>
  list.flatMap((n) => (picked.includes(idOf(n)) ? [n] : typeof n === "string" ? [] : tops(n.items, picked)));

/** The ids of the lines that are on screen, from top to bottom. */
export const rows = (list: Node[], closed: Set<string>): string[] =>
  list.flatMap((n) => [idOf(n), ...(typeof n === "string" || closed.has(n.id) ? [] : rows(n.items, closed))]);

/** Puts `change` in the place of the line `id`. */
const swap = (list: Node[], id: string, change: (n: Node) => Node[]): Node[] =>
  list.flatMap((n) => (idOf(n) === id ? change(n) : [typeof n === "string" ? n : { ...n, items: swap(n.items, id, change) }]));

const without = (list: Node[], ids: string[]): Node[] => ids.reduce((all, id) => swap(all, id, () => []), list);

/** A new folder that holds the picked lines, where the first of them was. */
export function filed(list: Node[], picked: string[], name: string): Node[] {
  const move = tops(list, picked);
  const folder: Folder = { id: freeId(list), name, items: move };
  if (!move.length) return [...list, folder];
  const first = idOf(move[0]);
  return swap(without(list, move.slice(1).map(idOf)), first, () => [folder]);
}

export const renamed = (list: Node[], id: string, name: string) => swap(list, id, (n) => [typeof n === "string" ? n : { ...n, name }]);
export const unpacked = (list: Node[], id: string) => swap(list, id, (n) => (typeof n === "string" ? [n] : n.items));

/** Out of its folder, to just after it. */
export function movedOut(list: Node[], id: string): Node[] {
  const found = find(list, id);
  if (!found?.parent) return list;
  return swap(without(list, [id]), found.parent.id, (folder) => [folder, found.node]);
}

/** Dragged lines go into a folder, before a part, or to the end. Nothing goes into itself. */
export function dropped(list: Node[], picked: string[], on?: string): Node[] | undefined {
  const move = tops(list, picked);
  if (!move.length || (on && move.some((n) => find([n], on)))) return;
  const rest = without(list, move.map(idOf));
  if (!on) return [...rest, ...move];
  return swap(rest, on, (n) => (typeof n === "string" ? [...move, n] : [{ ...n, items: [...n.items, ...move] }]));
}

/** The next folder id, which the core would give too. */
export function freeId(list: Node[]): string {
  const numbers = (l: Node[]): number[] => l.flatMap((n) => (typeof n === "string" ? [] : [Number(n.id.slice(1)) || 0, ...numbers(n.items)]));
  return `d${Math.max(0, ...numbers(list)) + 1}`;
}

export function freeName(list: Node[]): string {
  const names = (l: Node[]): string[] => l.flatMap((n) => (typeof n === "string" ? [] : [n.name, ...names(n.items)]));
  const used = new Set(names(list));
  let n = 1;
  while (used.has(`Folder ${n}`)) n++;
  return `Folder ${n}`;
}
