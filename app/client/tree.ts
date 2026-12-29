/** What the version tree and the history bar work out from the git line. */
import type { Document, Snapshot, Step, Version } from "./api";

/** Which column each version is in. A branch keeps its column until it meets its parent. */
export function lanes(versions: Version[]) {
  const waiting: (string | undefined)[] = [];
  const column = new Map<string, number>();
  for (const v of versions) {
    let lane = waiting.indexOf(v.hash);
    if (lane < 0) lane = waiting.includes(undefined) ? waiting.indexOf(undefined) : waiting.length;
    column.set(v.hash, lane);
    for (let i = 0; i < waiting.length; i++) if (waiting[i] === v.hash) waiting[i] = undefined;
    waiting[lane] = v.parents[0];
  }
  return column;
}

/** The open line: the current branch, or the open change, and all that led to it. Oldest first. */
export function line({ versions, position }: Snapshot) {
  const by = new Map(versions.map((v) => [v.hash, v]));
  const tip = versions.find((v) => position.branch && v.branches.includes(position.branch))?.hash ?? position.hash;
  const found: string[] = [];
  for (let v = by.get(tip); v; v = by.get(v.parents[0])) found.push(v.hash);
  return found.reverse();
}

/** By step of the history bar (0 is Start): how much other work starts there, and the change where it does. */
export function forks(open: Snapshot, steps: Step[]) {
  const mine = line(open);
  const on = new Set(mine);
  const others = new Map<string, number>();
  for (const v of open.versions) {
    const parent = v.parents[0];
    if (parent && on.has(parent) && !on.has(v.hash)) others.set(parent, (others.get(parent) ?? 0) + 1);
  }
  const number = new Map(steps.map((s, i) => [s.hash, i + 1]));
  const marks = new Map<number, { count: number; at: string }>();
  let step = 0;
  for (const hash of mine) {
    step = number.get(hash) ?? step;
    const count = others.get(hash);
    if (count) marks.set(step, { count: (marks.get(step)?.count ?? 0) + count, at: hash });
  }
  return marks;
}

export type Difference = { name: string; how: "there" | "here" | "changed"; part?: string };

/** What is different between the open recipe and another one. */
export function differences(here: Document, there: Document): Difference[] {
  const found: Difference[] = [];
  const compare = <T extends { id: string; name: string }>(a: T[], b: T[], part: boolean) => {
    for (const other of b) {
      const same = a.find((x) => x.id === other.id);
      if (!same) found.push({ name: other.name, how: "there", part: part ? other.id : undefined });
      else if (JSON.stringify(same) !== JSON.stringify(other)) found.push({ name: other.name, how: "changed", part: part ? other.id : undefined });
    }
    for (const x of a) if (!b.some((o) => o.id === x.id)) found.push({ name: x.name, how: "here", part: part ? x.id : undefined });
  };
  compare(here.parts, there.parts, true);
  compare(here.sketches ?? [], there.sketches ?? [], false);
  for (const name of new Set([...Object.keys(here.variables), ...Object.keys(there.variables)])) {
    const [a, b] = [here.variables[name], there.variables[name]];
    if (a !== b) found.push({ name: `#${name}`, how: a === undefined ? "there" : b === undefined ? "here" : "changed" });
  }
  if (JSON.stringify(here.copies ?? []) !== JSON.stringify(there.copies ?? [])) found.push({ name: "Copies in the assembly", how: "changed" });
  return found;
}
