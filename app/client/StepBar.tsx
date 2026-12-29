/** The bar under the header: the open tab's own history, and the named versions of the project. */
import { keys } from "./keys";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Area, Snapshot } from "./api";
import { askText, menuFor, type Item } from "./ContextMenu";
import { icons } from "./icons";
import { Dropdown, when } from "./ui";
import { forks } from "./tree";

type Props = {
  open: Snapshot;
  tab: "Design" | "Assembly" | "Print";
  /** A sketch is open: rolling would throw it away. */
  busy: boolean;
  onRoll: (area: Area, to: number) => void;
  onChange: (hash: string) => void;
  onTag: (name: string) => Promise<boolean>;
  onTagAt: (hash: string, name: string) => void;
  onBranchAt: (hash: string, name: string) => void;
  onBranchFrom: (tag: string) => void;
  /** Whether the version tree is open. */
  tree: boolean;
  /** Opens or closes the tree. With a change, opens it there. */
  onTree: (at?: string) => void;
};

export function StepBar({ open, tab, busy, ...on }: Props) {
  return (
    <div className="steps card" role="group" aria-label={`${tab} history`}>
      {tab === "Print" ? <Exports open={open} onChange={on.onChange} /> : <Rolls open={open} tab={tab} busy={busy} onRoll={on.onRoll} onTree={on.onTree} onTagAt={on.onTagAt} onBranchAt={on.onBranchAt} />}
      <button className={on.tree ? "open" : ""} title="Every change of every branch" disabled={busy} onClick={() => on.onTree()}>{icons.branch}Version tree</button>
      <Versions open={open} {...on} />
    </div>
  );
}

type RollsProps = { open: Snapshot; tab: "Design" | "Assembly"; busy: boolean } & Pick<Props, "onRoll" | "onTree" | "onTagAt" | "onBranchAt">;

function Rolls({ open, tab, busy, onRoll, onTree, onTagAt, onBranchAt }: RollsProps) {
  const area: Area = tab === "Design" ? "design" : "assembly";
  const { list, done, back, forward } = open[area];
  const tags = new Map(open.tags.map((t) => [t.hash, t.name]));
  const marks = forks(open, list);
  const items = (i: number, hash: string, message: string): Item[] => [
    { heading: message },
    { label: "Go back to here", disabled: busy || i + 1 === done, run: () => onRoll(area, i + 1) },
    { label: "Branch from here…", disabled: busy, run: () => void askText("Branch name").then((name) => name !== undefined && onBranchAt(hash, name)) },
    { label: "Name this version…", run: () => void askText("Version name").then((name) => name && onTagAt(hash, name)) },
    { label: "Show in version tree", disabled: busy, run: () => onTree(hash) },
  ];
  const mark = (step: number) => {
    const mine = marks.get(step);
    if (!mine) return null;
    return (
      <button className="forks" title={`${mine.count} other ${mine.count === 1 ? "line" : "lines"} of work start here`} disabled={busy} onClick={() => onTree(mine.at)}>
        {icons.branch}{mine.count}
      </button>
    );
  };
  const button = (name: string, to: number | null, message: string | undefined, keys: string, icon: ReactNode) => (
    <button title={to === null ? `${name}: nothing in ${tab}` : `${name}: ${message} (${keys})`} aria-label={name} disabled={busy || to === null} onClick={() => onRoll(area, to!)}>
      {icon}
    </button>
  );
  return (
    <>
      {button("Roll back", back, list[back ?? 0]?.message, keys("Ctrl+Z"), icons.back)}
      {button("Go forward", forward, list[(forward ?? 1) - 1]?.message, keys("Ctrl+Shift+Z"), icons.forward)}
      <span className="count">{tab} changes <span className="dim">{done} of {list.length}</span></span>
      <Strip at={`${area} ${open.position.hash}`}>
        <button className={done ? "" : "on"} aria-current={done ? undefined : "step"} title={`Before the first ${area} change`} disabled={busy} onClick={() => done && onRoll(area, 0)}>Start</button>
        {mark(0)}
        {list.map((s, i) => (
          <Fragment key={s.hash}>
          <button
            className={i + 1 === done ? "on" : i >= done ? "undone" : ""}
            aria-current={i + 1 === done ? "step" : undefined}
            title={`${s.message} [${s.hash}], ${when(s.when)}`}
            disabled={busy}
            onClick={() => i + 1 !== done && onRoll(area, i + 1)}
            onContextMenu={menuFor(() => items(i, s.hash, s.message))}
          >
            <span className="cut">{s.message}</span>
            {tags.has(s.hash) && <span className="tag">{tags.get(s.hash)}</span>}
          </button>
          {mark(i + 1)}
          </Fragment>
        ))}
      </Strip>
    </>
  );
}

/** Printing is not built yet, so this shows the files that were saved for it. */
function Exports({ open, onChange }: { open: Snapshot; onChange: Props["onChange"] }) {
  const { exports, position } = open;
  const known = new Set(open.versions.map((v) => v.hash));
  const tags = new Map(open.tags.map((t) => [t.hash, t.name]));
  return (
    <>
      <span className="count">Saved files <span className="dim">{exports.length || "none yet"}</span></span>
      <Strip at={`print ${exports.length}`}>
        {exports.map((e, i) => {
          const now = e.hash === position.hash;
          const from = tags.get(e.hash) ?? e.hash;
          return (
            <button
              key={e.file}
              aria-current={i === exports.length - 1 ? "step" : undefined}
              title={`${e.file}, ${when(e.when)}. ${now ? "Made from what is open now." : known.has(e.hash) ? `Made from ${from}. Opens it.` : `Made from ${from}.`}`}
              onClick={() => !now && known.has(e.hash) && onChange(e.hash)}
            >
              <span className={now ? "dot now" : "dot"} />
              <span className="cut">{now ? "Current" : `From ${from}`}: {e.file.replace(`-${e.hash}`, "")}</span>
            </button>
          );
        })}
      </Strip>
    </>
  );
}

/** One line that scrolls sideways. The open step stays in sight when `at` changes. */
function Strip({ at, children }: { at: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const line = box.current!;
    const on = line.querySelector<HTMLElement>("[aria-current]");
    if (on) line.scrollLeft = on.offsetLeft + on.offsetWidth + 90 - line.clientWidth;
  }, [at]);
  return <div className="strip" ref={box} onWheel={(e) => void (box.current!.scrollLeft += e.deltaY)}>{children}</div>;
}

function Versions({ open, onChange, onTag, onBranchFrom }: Pick<Props, "open" | "onChange" | "onTag" | "onBranchFrom">) {
  const [name, setName] = useState("");
  const { tags, position } = open;
  const here = tags.find((t) => t.hash === position.hash);
  return (
    <Dropdown right title="Versions of the whole project" label={<>{icons.tag}<span className="label">{here?.name ?? "Versions"}</span>{icons.down}</>}>
      {(close) => (
        <>
          <div className="heading">Versions of the whole project</div>
          {!tags.length && <p className="dim note">No versions yet.</p>}
          {tags.map((t) => (
            <div className="row" key={t.name}>
              <button role="menuitem" className={t.hash === position.hash ? "grow on" : "grow"} onClick={() => (close(), t.hash !== position.hash && onChange(t.hash))}>
                {icons.tag}
                <span className="grow cut">{t.name}</span>
                <span className="dim">{t.hash === position.hash ? "open" : <span className="mono">{t.hash}</span>}</span>
              </button>
              <button role="menuitem" title={`Start a branch from ${t.name}`} onClick={() => (close(), onBranchFrom(t.name))}>{icons.branch}Start a branch</button>
            </div>
          ))}
          <div className="separator" />
          <form className="inline" onSubmit={(e) => (e.preventDefault(), void onTag(name.trim()).then((done) => done && setName("")))}>
            <input aria-label="Version name" placeholder="v1.0" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} />
            <button disabled={!name.trim()}>Create version</button>
          </form>
          <p className="dim note">Saves the whole project as it is now. A version never changes.</p>
        </>
      )}
    </Dropdown>
  );
}
