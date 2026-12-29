/** The sketch tools, grouped like the list in issue 0019. */
import { useState } from "react";

const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const I: Record<string, string> = {
  select: "M4 2l8 7H8l-2 4z", line: "M3 13L13 3M3 13h.01M13 3h.01", mid: "M3 13L13 3M7 7l2 2", rect: "M3 4h10v8H3zM3 4h.01M13 12h.01", crect: "M3 4h10v8H3zM8 8h.01M8 8l5-4", arect: "M2 9l8-6 4 4-8 6z",
  circle: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8 8h.01", circle3: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8 2.5h.01M3 11h.01M13 11h.01", ellipse: "M8 4c3.6 0 6.5 1.8 6.5 4S11.6 12 8 12 1.5 10.2 1.5 8 4.4 4 8 4",
  arc3: "M2.5 12C3 2 13 2 13.5 12M8 4.5h.01", tarc: "M2 13h5c4 0 6-3 6-10", carc: "M3 12a9 9 0 0 1 9-9M12 12h.01",
  poly: "M8 2l5.5 4-2 7h-7l-2-7z", poly2: "M8 2l5.5 4-2 7h-7l-2-7zM8 5.5a2.6 2.6 0 1 0 .01 0", spline: "M2 12c3-10 5 4 8-2s2-6 4-6", bez: "M2 13C3 3 13 13 14 3M2 13h.01M14 3h.01", point: "M8 8h.01M8 4v2M8 10v2M4 8h2M10 8h2",
  cons: "M2 14L5 11M7 9l2-2M11 5l3-3", offset: "M3 13V3h10M6 13V6h7", slot: "M5 5h6a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6z", fillet: "M3 3v5a5 5 0 0 0 5 5h5", chamfer: "M3 3v6l4 4h6",
  trim: "M3 3l10 10M13 3L9 7M7 9l-4 4", extend: "M2 8h8M10 3v10M7 5l3 3-3 3", split: "M2 8h4M10 8h4M8 3v10", mirror: "M8 2v12M6 4L2 12h4zM10 4l4 8h-4z", lpat: "M2 6h3v4H2zM6.5 6h3v4h-3zM11 6h3v4h-3z", cpat: "M8 2h.01M13 5h.01M13 11h.01M8 14h.01M3 11h.01M3 5h.01",
  transform: "M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6L2 8l2 2M12 6l2 2-2 2", dim: "M2 4v8M14 4v8M2 8h12M4 6L2 8l2 2M12 6l2 2-2 2",
  par: "M3 12L9 2M7 14l6-10", horiz: "M2 8h12", vert: "M8 2v12", perp: "M3 13h10M8 13V3", equal: "M3 6h10M3 10h10", fix: "M5 7V5a3 3 0 0 1 6 0v2M4 7h8v6H4z",
  vertex: "M5 5h6v6H5zM2 2l3 3M14 14l-3-3", midpoint: "M2 13h12M8 5l3.5 6h-7z", center: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8 6v4M6 8h4", inter: "M3 3l10 10M13 3L3 13M6 6h4v4H6z", curve: "M2 12C6 2 10 2 14 12M8 2.5v4M6 4.5h4", grid: "M2 5.5h12M2 10.5h12M5.5 2v12M10.5 2v12", hv: "M3 3v10h10M3 9h4v4", move: "M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6L2 8l2 2M12 6l2 2-2 2",
  close: "M4 4l8 8M12 4l-8 8",
};
export const icon = (name: string) => glyph(I[name === "mid-snap" ? "midpoint" : name]);

/** id, name, key */
type Tool = [string, string, string?];
const GROUPS: (Tool[] | null)[] = [
  [["select", "Select", "S"]],
  [["line", "Line", "L"], ["mid", "Midpoint line"]],
  [["rect", "Corner rectangle", "G"], ["crect", "Center point rectangle", "R"], ["arect", "Aligned rectangle"]],
  [["circle", "Center point circle", "C"], ["circle3", "3 point circle"], ["ellipse", "Ellipse"]],
  [["arc3", "3 point arc", "A"], ["tarc", "Tangent arc"], ["carc", "Center point arc"]],
  [["poly", "Inscribed polygon"], ["poly2", "Circumscribed polygon"]],
  [["spline", "Spline"], ["bez", "Bézier curve"]],
  [["point", "Point"]],
  null,
  [["cons", "Construction", "Q"]],
  [["offset", "Offset", "O"], ["slot", "Slot"]],
  [["fillet", "Sketch fillet"], ["chamfer", "Sketch chamfer"]],
  [["trim", "Trim", "M"], ["extend", "Extend", "X"], ["split", "Split"]],
  [["mirror", "Mirror"]],
  [["lpat", "Linear pattern"], ["cpat", "Circular pattern"]],
  [["transform", "Transform"]],
  null,
  [["dim", "Dimension", "D"]],
  null,
  [["horiz", "Horizontal"]],
  [["vert", "Vertical"]],
  [["par", "Parallel"]],
  [["perp", "Perpendicular"]],
  [["equal", "Equal"]],
  [["fix", "Fix"]],
];

export const keyTool = (key: string) => GROUPS.flatMap((g) => g ?? []).find((t) => t[2] === key)?.[0];

export function Toolbar({ tool, cons, onPick }: { tool: string; cons: boolean; onPick: (tool: string) => void }) {
  const [open, setOpen] = useState<number>();
  /** The tool that each group shows. */
  const [shown, setShown] = useState<Record<number, string>>({});
  return (
    <div className="toolbar card" role="toolbar" aria-label="Sketch tools">
      {GROUPS.map((group, i) => {
        if (!group) return <span key={i} className="sep" />;
        const t = group.find((x) => x[0] === tool) ?? group.find((x) => x[0] === shown[i]) ?? group[0];
        const pick = (id: string) => {
          setOpen(undefined);
          setShown((all) => ({ ...all, [i]: id }));
          onPick(id);
        };
        return (
          <div key={i} className="tool" onMouseLeave={() => setOpen(undefined)}>
            <button title={t[2] ? `${t[1]} (${t[2]})` : t[1]} aria-label={t[1]} aria-pressed={t[0] === "cons" ? cons : tool === t[0]} onClick={() => pick(t[0])}>{icon(t[0])}</button>
            {group.length > 1 && <button className="more" aria-label={`More ${t[1]} tools`} aria-expanded={open === i} onClick={() => setOpen(open === i ? undefined : i)}>▾</button>}
            {open === i && (
              <div className="menu" role="menu">
                {group.map(([id, name, key]) => (
                  <button role="menuitem" key={id} onClick={() => pick(id)}>
                    {icon(id)}<span className="grow">{name}</span><span className="dim">{key}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
