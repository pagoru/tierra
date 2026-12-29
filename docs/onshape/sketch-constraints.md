# Sketch: constraints

Pick entities then the tool, or turn the tool on and pick pairs until it is turned off. **Tierra:** none; needs a solver.

| Constraint | Key | Applies to |
| --- | --- | --- |
| Coincident | I | Points, curves, planes (infinite geometry) |
| Concentric | Shift+O | Circles, arcs, points |
| Parallel | B | Lines |
| Tangent | T | Curves, curve and plane |
| Horizontal | H | Lines, sets of points |
| Vertical | V | Lines, sets of points |
| Perpendicular | Shift+L | Two lines |
| Equal | E | Line lengths, radii; a dimensioned one wins |
| Midpoint | Shift+M | Point to line or arc, or a point between two points |
| Normal | Shift+K | Line and curve, curve and plane |
| Pierce | Shift+G | Point to where an outside curve crosses the plane |
| Symmetric | Shift+Q | Two like entities about a line (underlying curves only) |
| Fix | Shift+J | Pins an entity |
| Curvature (G2) | Shift+U | Splines and conics |
| Flow (G3) | | Spline or conic with another curve or edge |

Automatic only: Quadrant (point on an ellipse axis), Use, Intersection.

## Inferencing

While drawing, hints appear for horizontal, vertical, midpoint, parallel, coincident and origin alignment, and add the constraint. Hovering existing geometry "wakes" it. Shift suppresses them.

## Viewing and repair

- Hover shows an entity's constraints; Shift keeps all visible; icons can be dragged or deleted. Links to other sketches have a blue background; conflicts are white on red.
- Constraint manager: list with filters by type, source (internal, external, in context) and state (driven, solved, error); sort, highlight, zoom, delete.
- Profile inspector: lists gaps and open loops, step through them.
