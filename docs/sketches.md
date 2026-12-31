# Sketches

A sketch is a drawing on the Top, Front or Right plane, or on a flat face of a part: lines, arcs, circles, ellipses, splines, Bezier curves and points, with constraints and dimensions. Sketches are saved in `tierra.json` next to the parts, in mm, and each change is one commit.

## In the app

- **Sketch** (Shift+S) on the tool bar, then click a plane or a flat face. The list above the parts shows or hides each sketch.
- It is drawn inside the 3D view: the camera turns to face the plane and goes back after. The view still turns, moves and zooms; **Look at** faces the plane again.
- The model stays in view, and the corners, midpoints, centers and edges of parts and other sketches snap.
- Double-click a sketch in the list, or a region in the view, to edit it. **Final** also shows what was made after it.
- While sketching there is a sketch tool bar, snap toggles, and boxes on the plane to type exact values. Typed sizes become dimensions. Lengths use Settings > Units.
- Snapping is on while drawing. While moving, hold Ctrl or turn on "Always snap while moving".
- Click a vertex to type its place, round or bevel the corner, or delete it.
- Curves that cross stay whole. **Trim** (M): click a piece, or drag across pieces, to cut up to the nearest crossing; with no crossing the curve goes whole. An ellipse is cut into arcs like a circle. Splines and Bezier curves only go whole.
- Editing the sketch rebuilds the parts made from it.

## Extrude

Sketch regions and flat faces become parts with Extrude and the other tools: see [solids.md](solids.md).

Differences from Onshape: snaps and trimmed ends do not stay linked, and a face sketch keeps its plane if the face moves.

Parts drawn before sketches keep their rectangle and circle editor.

## Code

| Where | What it does |
| --- | --- |
| `app/cad/src/sketch.rs` | The saved sketch and extruding it |
| `tc_regions` in `occ/occ.cpp` | Curves to regions to a solid |
| `client/sketch/cross.ts`, `trim.ts` | Crossings, regions, Trim |
| `app/client/sketch/` | Sketching: tools, snapping, and the constraint solver |
| `app/client/design/` | Picking, the tool bar and the dialogs |
| `model.rs`, `make.rs` | Features made from picks; `try_out` in `project.rs` previews them |

The client places the points; the core only reads them. A sketch in use cannot be deleted.

## Not built yet

Text, Use/project, Intersection and DXF import; coincident, concentric, tangent, midpoint and symmetric constraints; formulas and variables in sketch dimensions.
