/** Every change of every branch, as a panel beside the 3D view or on the whole window. Nothing here deletes. */
import { useEffect, useMemo, useState } from "react";
import { api, type Document, type Snapshot, type View } from "./api";
import { icons } from "./icons";
import { shownOf, type Shown } from "./scene";
import { differences, lanes, line } from "./tree";
import { when } from "./ui";
import { View3D } from "./View3D";

const ROW = 48;
const COLORS = ["#6ea0ff", "#e8a21c", "#a5c261", "#b58ac9", "#e5786f"];

/** `at`: the change to start on. */
export type Tree = { full: boolean; at?: string };

type Props = {
  open: Snapshot;
  tree: Tree;
  onTree: (tree: Tree | undefined) => void;
  onVersion: (hash: string) => void;
  onBranch: (name: string) => void;
  onNewBranch: (hash: string, name: string) => Promise<boolean>;
  onRestore: (hash: string) => void;
  onError: (why: string) => void;
};

export function VersionTree({ open, tree, onTree, ...on }: Props) {
  const [picked, setPicked] = useState(tree.at);
  const [only, setOnly] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [name, setName] = useState("");
  /** The project as it was at the picked change. */
  const [then, setThen] = useState<{ hash: string; document: Document; views: View[] }>();
  useEffect(() => setPicked(tree.at), [tree.at]);
  useEffect(() => {
    if (!picked) return;
    let stale = false;
    api.look(open.id, picked).then(
      ([document, views]) => !stale && setThen({ hash: picked, document, views }),
      (e) => !stale && on.onError(String(e)),
    );
    return () => void (stale = true);
  }, [open.id, picked]);

  const { versions, position } = open;
  const mine = new Set(only ? line(open) : []);
  const list = only ? versions.filter((v) => mine.has(v.hash)) : versions;
  const column = lanes(list);
  const row = new Map(list.map((v, i) => [v.hash, i]));
  const x = (hash: string) => 14 + (column.get(hash) ?? 0) * 16;
  const y = (hash: string) => (row.get(hash) ?? list.length) * ROW + ROW / 2;
  const color = (hash: string) => COLORS[(column.get(hash) ?? 0) % COLORS.length];
  const width = 28 + Math.max(0, ...column.values()) * 16;

  const version = versions.find((v) => v.hash === picked);
  const looked = then && then.hash === picked ? then : undefined;
  const different = looked ? differences(open.document, looked.document) : [];
  const here = picked === position.hash;

  const shown = useMemo((): Shown[] => {
    if (!looked) return shownOf(open.document, open.parts);
    const there = shownOf(looked.document, looked.views);
    if (!comparing) return there;
    const gone = new Set(differences(open.document, looked.document).filter((d) => d.how !== "there").map((d) => d.part));
    return [...there, ...shownOf(open.document, open.parts).filter((s) => gone.has(s.view.id)).map((s) => ({ ...s, ghost: true }))];
  }, [looked, comparing, open]);

  const pick = (hash: string) => (setPicked(hash), setComparing(false), setName(""));
  const tip = version?.branches.find((b) => b === position.branch) ?? version?.branches[0];
  const label = comparing ? "Comparing. Dashed: only in what is open." : version && !here ? `Preview, read only: ${version.message}` : "Drag to orbit, right-drag to pan, scroll to zoom.";

  return (
    <>
      <aside className={tree.full ? "tree card full" : "tree card"} aria-label="Version tree">
        <header>
          <h2>Version tree</h2>
          <div className="seg">
            <button className={tree.full ? "" : "on"} onClick={() => onTree({ full: false, at: picked })}>Panel</button>
            <button className={tree.full ? "on" : ""} onClick={() => onTree({ full: true, at: picked })}>Full</button>
          </div>
          <button title="Close" aria-label="Close the version tree" onClick={() => onTree(undefined)}>{icons.close}</button>
        </header>
        <div className="seg">
          <button className={only ? "" : "on"} onClick={() => setOnly(false)}>All branches</button>
          <button className={only ? "on" : ""} onClick={() => setOnly(true)}>Current and parents</button>
        </div>
        <div className="scroll">
          <div className="line">
            <svg width={width} height={list.length * ROW} aria-hidden>
              {list.flatMap((v) =>
                v.parents.filter((p) => row.has(p)).map((p) => {
                  const [x1, y1, x2, y2] = [x(v.hash), y(v.hash), x(p), y(p)];
                  const side = x1 > x2 ? v.hash : p;
                  return <path key={v.hash + p} d={`M${x1} ${y1}V${y2 - ROW / 2}C${x1} ${y2} ${x2} ${y2 - ROW / 2} ${x2} ${y2}`} stroke={color(side)} />;
                }),
              )}
              {list.map((v) => (
                <circle key={v.hash} cx={x(v.hash)} cy={y(v.hash)} r={v.tags.length ? 6 : 4.5} stroke={color(v.hash)} style={{ fill: v.branches.length ? "var(--island)" : color(v.hash) }} />
              ))}
            </svg>
            {list.map((v) => (
              <button
                key={v.hash}
                className={v.hash === position.hash ? "version on" : v.hash === picked ? "version picked" : "version"}
                style={{ height: ROW, paddingLeft: width + 6 }}
                title={v.message}
                onClick={() => pick(v.hash)}
              >
                <span className="cut">
                  {v.branches.map((b) => <span key={b} className="pill" style={{ color: color(v.hash) }}>{b}</span>)}{" "}
                  {v.tags.map((t) => <strong key={t} className="tag">{t} </strong>)}
                  {v.message}
                </span>
                <span className="dim cut">{v.hash === position.hash && "Open now · "}<span className="mono">{v.hash}</span> {when(v.when)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="acts">
          {!version ? (
            <p className="dim">Pick a change to look at it, branch from it, restore it or compare it. Nothing is ever deleted.</p>
          ) : (
            <>
              <p className="cut"><strong>{version.tags[0] ? `${version.tags[0]}: ` : ""}{version.message}</strong></p>
              <button className="primary" disabled={here && (!tip || tip === position.branch)} onClick={() => (onTree(undefined), tip ? on.onBranch(tip) : on.onVersion(version.hash))}>
                {tip ? `Open ${tip}` : "Open"}
              </button>
              <button className={comparing ? "open" : ""} aria-pressed={comparing} disabled={here} onClick={() => setComparing(!comparing)}>Compare</button>
              <button disabled={here || !looked || !different.length} title="Brings it back as a new change" onClick={() => on.onRestore(version.hash)}>
                Restore{position.branch ? ` to ${position.branch}` : ""}
              </button>
              <form className="inline" onSubmit={(e) => (e.preventDefault(), void on.onNewBranch(version.hash, name.trim()).then((done) => done && onTree(undefined)))}>
                <input aria-label="Branch name" placeholder={`from-${version.tags[0] ?? version.hash}`} spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} />
                <button>Branch from here</button>
              </form>
              {comparing && (
                <ul>
                  {different.map((d) => (
                    <li key={d.how + d.name} className={d.how === "there" ? "new-there" : d.how === "here" ? "gone" : ""}>
                      {d.how === "there" ? `+ ${d.name} (only there)` : d.how === "here" ? `− ${d.name} (only in what is open)` : `~ ${d.name} (different)`}
                    </li>
                  ))}
                  {!different.length && <li className="dim">No differences.</li>}
                </ul>
              )}
            </>
          )}
        </div>
      </aside>
      {!tree.full && <View3D shown={shown} onPick={() => {}} hint={label} />}
    </>
  );
}
