/** The tools over the model, after the Part Studio toolbar of Onshape. What is not built names its issue. */
import { useState } from "react";
import { KINDS, type Kind } from "./make";
import { CURVES, FRAMES, SHEET, SURFACES, TOOLS } from "./constructTools";
import type { Tool } from "./Modify";
import { SHAPE_NAMES, type ShapeTool } from "./Shapes";

const glyph = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
const SKETCH = "M3 13l1-4 7-7 3 3-7 7zM9.5 3.5l3 3";
const EXTRUDE = "M3 11l5 2.5 5-2.5-5-2.5zM8 8V1.5M5.5 4L8 1.5 10.5 4";

/** An icon, its issue and the tools under it. `null` is a line between groups. */
const TODO: ([string, string, string[]] | null)[] = [
];

const MAKE: [Kind, string][] = [
  ["extrude", EXTRUDE],
  ["revolve", "M8 2v12M11 4c2 2 2 6 0 8"],
  ["sweep", "M3 13c0-6 4-10 10-10M3 13h.01M13 3h.01"],
  ["loft", "M4 3h8M2 13h12M4 3L2 13M12 3l2 10"],
  ["thicken", "M2 6c4-4 8 4 12 0M2 10c4-4 8 4 12 0M2 6v4M14 6v4"],
  ["enclose", "M2 5l6-3 6 3v6l-6 3-6-3zM2 5l6 3 6-3M8 8v6"],
  ["rib", "M3 2v12h11M3 6l8 8"],
];

const MENUS: [string, string, readonly string[]][] = [
  ["Surface tools", "M2 10c4-6 8 4 12-2", SURFACES],
  ["Curve tools", "M2 12C3 2 13 14 14 4", CURVES],
  ["Frame tools", "M3 14V3h10v11", FRAMES],
  ["Sheet metal tools", "M2 4h8l4 4v4M2 4v8h12", SHEET],
];

/** The modeling tools in their groups: the tool, its title and icon. */
const MODIFY: [Tool, string, string][][] = [
  [
    ["fillet", "Fillet (Shift+F)", "M3 3v5a5 5 0 0 0 5 5h5"],
    ["chamfer", "Chamfer", "M3 3v6l4 4h6"],
    ["blend", "Face blend", "M3 2v7a4 4 0 0 0 4 4h7M3 2h2M14 13v-2"],
  ],
  [["shell", "Shell", "M3 3h10v10H3zM6 3v7h4V3"]],
  [["draft", "Draft", "M3 14h10L11 3H5zM8 3v11"]],
  [
    ["hole", "Hole", "M8 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4"],
    ["thread", "External thread", "M5 2h6v12H5zM5 5l6 2M5 8l6 2M5 11l6 2"],
  ],
  [
    ["move", "Move face", "M3 13h10M8 10V2M5.5 4.5L8 2l2.5 2.5"],
    ["del", "Delete face", "M4 4l8 8M12 4l-8 8"],
    ["replace", "Replace face", "M2 11h6M8 5h6M5 9V3M3 5l2-2 2 2"],
    ["modfil", "Modify fillet", "M3 14V8a5 5 0 0 1 5-5h6M9 11h5"],
  ],
];

const SHAPES: [string, ShapeTool[]][] = [
  ["M2 6h3v4H2zM6.5 6h3v4h-3zM11 6h3v4h-3z", ["linear", "circular", "curve", "mirror"]],
  ["M6 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M10 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8", ["boolean", "split", "transform", "delete"]],
  ["M2 11l4-7h8l-4 7z", ["plane", "mate"]],
  ["M3 4l5 8M8 4L3 12M10 6h4M10 10h4", ["variable", "derived", "composite"]],
];

type Props = { onShape: (tool: ShapeTool) => void; shape?: ShapeTool; onSketch: () => void; onMake: (kind: Kind) => void; onModify: (tool: Tool) => void; onConstruct: (tool: string) => void; constructing?: string; placing: boolean; making?: Kind; modifying?: Tool };

export function DesignTools({ onShape, shape, onSketch, onMake, onModify, onConstruct, constructing, placing, making, modifying }: Props) {
  const [open, setOpen] = useState<number>();
  const [note, setNote] = useState("");
  const todo = (name: string, issue: string) => {
    setOpen(undefined);
    const text = `${name} is still to do: issue ${issue}.`;
    setNote(text);
    setTimeout(() => setNote((n) => (n === text ? "" : n)), 3000);
  };
  return (
    <div className="toolbar card" role="toolbar" aria-label="Design tools">
      <div className="group"><div>
      <div className="tool"><button title="Sketch (Shift+S)" aria-pressed={placing} onClick={onSketch}>{glyph(SKETCH)} Sketch</button></div>
      {MAKE.map(([kind, icon]) => {
        const key = kind === "extrude" ? " (Shift+E)" : kind === "revolve" ? " (Shift+W)" : "";
        return <div className="tool" key={kind}><button title={KINDS[kind] + key} aria-label={KINDS[kind]} aria-pressed={making === kind} onClick={() => onMake(kind)}>{glyph(icon)}</button></div>;
      })}
      </div><small>Create</small></div>
      <span className="sep" />
      <div className="group"><div>
      {MODIFY.map((group, i) => {
        // The one in use stands for its group.
        const [tool, title, icon] = group.find((t) => t[0] === modifying) ?? group[0];
        const key = TODO.length + i;
        return (
          <div className="tool" key={tool} onMouseLeave={() => setOpen(undefined)}>
            <button title={title} aria-label={title.split(" (")[0]} aria-pressed={modifying === tool} onClick={() => onModify(tool)}>{glyph(icon)}</button>
            {group.length > 1 && <button className="more" aria-label={`More ${group[0][1].split(" (")[0]} tools`} aria-expanded={open === key} onClick={() => setOpen(open === key ? undefined : key)}>▾</button>}
            {open === key && (
              <div className="menu" role="menu">
                {group.map(([other, name, path]) => (
                  <button role="menuitem" key={other} onClick={() => (setOpen(undefined), onModify(other))}>{glyph(path)}<span className="grow">{name}</span></button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      </div><small>Modify</small></div>
      <span className="sep" />
      <div className="group"><div>
      {SHAPES.map(([icon, tools], i) => {
        const at = 100 + i;
        const current = shape && tools.includes(shape) ? shape : tools[0];
        return (
          <div key={at} className="tool" onMouseLeave={() => setOpen(undefined)}>
            <button title={SHAPE_NAMES[current]} aria-label={SHAPE_NAMES[current]} aria-pressed={shape === current} onClick={() => onShape(current)}>{glyph(icon)}</button>
            <button className="more" aria-label={`More ${SHAPE_NAMES[tools[0]]} tools`} aria-expanded={open === at} onClick={() => setOpen(open === at ? undefined : at)}>▾</button>
            {open === at && (
              <div className="menu" role="menu">
                {tools.map((tool) => <button role="menuitem" key={tool} onClick={() => (setOpen(undefined), onShape(tool))}>{SHAPE_NAMES[tool]}</button>)}
              </div>
            )}
          </div>
        );
      })}
      {MENUS.map(([label, icon, tools], i) => (
        <div key={label} className="tool" onMouseLeave={() => setOpen(undefined)}>
          <button title={label} aria-label={label} aria-expanded={open === -1 - i} aria-pressed={!!constructing && tools.includes(constructing)} onClick={() => setOpen(open === -1 - i ? undefined : -1 - i)}>{glyph(icon)} ▾</button>
          {open === -1 - i && (
            <div className="menu" role="menu">
              {tools.map((tool) => (
                <button role="menuitem" key={tool} onClick={() => (setOpen(undefined), onConstruct(tool))}><span className="grow">{TOOLS[tool].name}</span></button>
              ))}
            </div>
          )}
        </div>
      ))}
      </div><small>Construct</small></div>
      {TODO.map((group, i) => {
        if (!group) return <span key={i} className="sep" />;
        const [icon, issue, names] = group;
        return (
          <div key={i} className="tool" onMouseLeave={() => setOpen(undefined)}>
            <button className="todo" title={`${names[0]} (TODO ${issue})`} aria-label={names[0]} onClick={() => todo(names[0], issue)}>{glyph(icon)}</button>
            {names.length > 1 && <button className="more" aria-label={`More ${names[0]} tools`} aria-expanded={open === i} onClick={() => setOpen(open === i ? undefined : i)}>▾</button>}
            {open === i && (
              <div className="menu" role="menu">
                {names.map((name) => (
                  <button role="menuitem" key={name} onClick={() => todo(name, issue)}><span className="grow">{name}</span><span className="dim">TODO {issue}</span></button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <span className="dim note" role="status">{note}</span>
    </div>
  );
}
