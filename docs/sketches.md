# Sketches

A sketch is a drawing on the Top, Front or Right plane: lines, arcs, circles, ellipses, splines, Bezier curves and points, with constraints and dimensions. Sketches are saved in `tierra.json` next to the parts, in mm, and each change is one commit.

## In the app

- **+ Sketch** on the Design tab, then pick a plane. The list above the parts shows or hides each sketch.
- The sketch screen has a tool bar, rulers, snap toggles, and boxes on the plane to type exact values. Typed sizes become dimensions. Lengths use Settings > Units.
- Snapping is on while drawing. While moving, hold Ctrl or turn on "Always snap while moving".
- Click a vertex to type its place, round or bevel the corner, or delete it.
- **Extrude** makes a new part, adds to one or cuts from it. Outlines inside outlines are holes. Editing the sketch rebuilds the parts made from it.

Parts drawn before sketches keep their rectangle and circle editor.

## Code

| Where | What it does |
| --- | --- |
| `app/cad/src/sketch.rs` | The saved sketch, its closed outlines, and extruding them |
| `tc_profile` in `occ/occ.cpp` | Curves to a solid |
| `app/client/sketch/` | The sketch screen: tools, snapping, and the constraint solver |

The client places the points; the core only reads them. A sketch in use cannot be deleted.

## Not built yet

Text, Use/project, Intersection and DXF import; coincident, concentric, tangent, midpoint and symmetric constraints; sketching on a part's face; formulas and variables in sketch dimensions.
