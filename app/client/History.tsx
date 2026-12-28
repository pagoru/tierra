/** The git line: every change of every branch. Picking one opens it. */
import type { Snapshot, Version } from "./api";
import { NewBranch } from "./TitleBar";
import { when } from "./ui";

const ROW = 48;
const COLORS = ["#6ea0ff", "#e8a21c", "#a5c261", "#b58ac9", "#e5786f"];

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

export function History({ open, onVersion, onNewBranch }: { open: Snapshot; onVersion: (hash: string) => void; onNewBranch: (name: string) => void }) {
  const { versions, position } = open;
  const column = lanes(versions);
  const row = new Map(versions.map((v, i) => [v.hash, i]));
  const x = (hash: string) => 14 + (column.get(hash) ?? 0) * 16;
  const y = (hash: string) => (row.get(hash) ?? versions.length) * ROW + ROW / 2;
  const color = (hash: string) => COLORS[(column.get(hash) ?? 0) % COLORS.length];
  const width = 28 + Math.max(0, ...column.values()) * 16;
  return (
    <aside className="side right card">
      <h2>All changes</h2>
      <p className="dim">From Design and Assembly, on every branch. Pick one to go back to it. If you edit it, a new branch starts there.</p>
      <NewBranch onCreate={onNewBranch} />
      <div className="line">
        <svg width={width} height={versions.length * ROW} aria-hidden>
          {versions.flatMap((v) =>
            v.parents.map((p) => {
              const [x1, y1, x2, y2] = [x(v.hash), y(v.hash), x(p), y(p)];
              const side = x1 > x2 ? v.hash : p;
              return <path key={v.hash + p} d={`M${x1} ${y1}V${y2 - ROW / 2}C${x1} ${y2} ${x2} ${y2 - ROW / 2} ${x2} ${y2}`} stroke={color(side)} />;
            }),
          )}
          {versions.map((v) => (
            <circle key={v.hash} cx={x(v.hash)} cy={y(v.hash)} r="5" stroke={color(v.hash)} style={{ fill: v.hash === position.hash ? color(v.hash) : "var(--island)" }} />
          ))}
        </svg>
        {versions.map((v) => (
          <button key={v.hash} className={v.hash === position.hash ? "version on" : "version"} style={{ height: ROW, paddingLeft: width + 6 }} title={v.message} onClick={() => v.hash !== position.hash && onVersion(v.hash)}>
            <span className="cut">{v.message}</span>
            <span className="dim cut">
              {v.branches.map((b) => <span key={b} style={{ color: color(v.hash) }}>{b} </span>)}
              {v.tags.map((t) => <span key={t} className="tag">{t} </span>)}
              <span className="mono">{v.hash}</span> {when(v.when)}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
