/** The tools over the model, after the Part Studio toolbar of Onshape. What is not built names its issue. */
import { glyph, ToolGroup } from "../ToolGroup";
import { ICONS, SHAPE_ICONS } from "./toolIcons";
import { KINDS, type Kind } from "./make";
import { CURVES, FRAMES, SHEET, SURFACES, TOOLS } from "./constructTools";
import type { Tool } from "./Modify";
import { SHAPE_NAMES, type ShapeTool } from "./Shapes";

const SKETCH = "M3 13l1-4 7-7 3 3-7 7zM9.5 3.5l3 3";
const EXTRUDE = "M3 11l5 2.5 5-2.5-5-2.5zM8 8V1.5M5.5 4L8 1.5 10.5 4";

const MAKE: [Kind, string][] = [
  ["extrude", EXTRUDE],
  ["revolve", "M8 2v12M11 4c2 2 2 6 0 8"],
  ["sweep", "M3 13c0-6 4-10 10-10M3 13h.01M13 3h.01"],
  ["loft", "M4 3h8M2 13h12M4 3L2 13M12 3l2 10"],
  ["thicken", "M2 6c4-4 8 4 12 0M2 10c4-4 8 4 12 0M2 6v4M14 6v4"],
  ["enclose", "M2 5l6-3 6 3v6l-6 3-6-3zM2 5l6 3 6-3M8 8v6"],
  ["rib", "M3 2v12h11M3 6l8 8"],
];

const MENUS: [string, readonly string[]][] = [
  ["Surface", SURFACES],
  ["Curve", CURVES],
  ["Frame", FRAMES],
  ["Sheet metal", SHEET],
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

const SHAPES: ShapeTool[][] = [
  ["linear", "circular", "curve", "mirror"],
  ["boolean", "split", "transform", "delete"],
  ["plane", "mate"],
  ["variable", "derived", "composite"],
];

type Props = { onImage: () => void; imaging: boolean; onShape: (tool: ShapeTool) => void; shape?: ShapeTool; onSketch: () => void; onMake: (kind: Kind) => void; onModify: (tool: Tool) => void; onConstruct: (tool: string) => void; constructing?: string; placing: boolean; making?: Kind; modifying?: Tool };

export function DesignTools({ onShape, shape, onImage, imaging, onSketch, onMake, onModify, onConstruct, constructing, placing, making, modifying }: Props) {
  return (
    <div className="toolbar card" role="toolbar" aria-label="Design tools">
      <div className="group"><div>
      <div className="tool"><button title="Sketch (Shift+S)" aria-pressed={placing} onClick={onSketch}>{glyph(SKETCH)} Sketch</button></div>
      <div className="tool"><button title="Reference image" aria-pressed={imaging} onClick={onImage}>{glyph("M2 3h12v10H2zM2 11l3.5-3.5 3 3 2-2L14 12M10.5 6h.01")} Image</button></div>
      {MAKE.map(([kind, icon]) => {
        const key = kind === "extrude" ? " (Shift+E)" : kind === "revolve" ? " (Shift+W)" : "";
        return <div className="tool" key={kind}><button title={KINDS[kind] + key} aria-label={KINDS[kind]} aria-pressed={making === kind} onClick={() => onMake(kind)}>{glyph(icon)}</button></div>;
      })}
      </div><small>Create</small></div>
      <span className="sep" />
      <div className="group"><div>
      {MODIFY.map((group) => (
        <ToolGroup key={group[0][0]} id={`design-${group[0][0]}`} label={group[0][1].split(" (")[0]} active={modifying} onPick={(t) => onModify(t as Tool)}
          items={group.map(([id, title, icon]) => ({ id, icon, name: title.split(" (")[0], key: title.match(/\((.*)\)/)?.[1] }))} />
      ))}
      </div><small>Modify</small></div>
      <span className="sep" />
      <div className="group"><div>
      {SHAPES.map((tools) => (
        <ToolGroup key={tools[0]} id={`design-${tools[0]}`} label={SHAPE_NAMES[tools[0]]} active={shape} onPick={(t) => onShape(t as ShapeTool)}
          items={tools.map((id) => ({ id, name: SHAPE_NAMES[id], icon: SHAPE_ICONS[id] }))} />
      ))}
      {MENUS.map(([label, tools]) => (
        <ToolGroup key={label} id={`design-${label}`} label={label} active={constructing} onPick={onConstruct}
          items={tools.map((id) => ({ id, name: TOOLS[id].name, icon: ICONS[id] }))} />
      ))}
      </div><small>Construct</small></div>
    </div>
  );
}
