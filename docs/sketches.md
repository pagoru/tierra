# Sketches

A sketch is a drawing on the Top, Front or Right plane, or on a flat face of a part: lines, arcs, circles, ellipses, splines, Bezier curves and points, with constraints and dimensions. Sketches are saved in `tierra.json` next to the parts, in mm, and each change is one commit.

## In the app

- **Sketch** (Shift+S) on the tool bar, then click a plane or a flat face. The list above the parts shows or hides each sketch.
- Parts and other sketches show faded under the drawing, and their corners, midpoints, centers and edges snap.
- Double-click a sketch in the list, or a region in the view, to edit it. **Final** also shows what was made after it.
- The sketch screen has a tool bar, rulers, snap toggles, and boxes on the plane to type exact values. Typed sizes become dimensions. Lengths use Settings > Units.
- Snapping is on while drawing. While moving, hold Ctrl or turn on "Always snap while moving".
- Click a vertex to type its place, round or bevel the corner, or delete it.
- Curves that cross stay whole. **Trim** (M): click a piece, or drag across pieces, to cut up to the nearest crossing; with no crossing the curve goes whole. Ellipses, splines and Bezier curves only go whole.
- Editing the sketch rebuilds the parts made from it.

## Extrude

- Click regions of sketches or flat faces to pick them, then **Extrude** (Shift+E). Crossing curves split the drawing into regions, and loose ends are ignored. A picked sketch stands for all of its regions, where outlines inside outlines are holes.
- **New**, **Add**, **Remove** or **Intersect**, with a merge scope. Adding to several parts merges them into the first.
- Depth: type it or drag the arrow on the model (Ctrl for 0.1 mm), or **Through all**. The result shows before **Accept**.
- A cut from a face starts going into the part.

Differences from Onshape: the sketch view stays flat, snaps and trimmed ends do not stay linked, and a face sketch keeps its plane if the face moves. Other end types, draft and thin are [issue 0031](https://github.com/pagoru/tierra/tree/issues/open).

Parts drawn before sketches keep their rectangle and circle editor.

## Code

| Where | What it does |
| --- | --- |
| `app/cad/src/sketch.rs` | The saved sketch and extruding it |
| `tc_regions` in `occ/occ.cpp` | Curves to regions to a solid |
| `client/sketch/cross.ts`, `trim.ts` | Crossings, regions, Trim |
| `app/client/sketch/` | The sketch screen: tools, snapping, and the constraint solver |
| `app/client/design/` | Picking, the tool bar and the extrude |
| `model.rs` | `profileExtrude` steps; `try_out` in `project.rs` previews them |

The client places the points; the core only reads them. A sketch in use cannot be deleted.

## Not built yet

Text, Use/project, Intersection and DXF import; coincident, concentric, tangent, midpoint and symmetric constraints; formulas and variables in sketch dimensions.
