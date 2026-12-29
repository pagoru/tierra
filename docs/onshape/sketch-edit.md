# Sketch: editing and import tools

Tierra has Trim; the Tierra sketch screen also has simple forms of some others: see [sketches.md](../sketches.md).

| Tool | Key | Input and behavior |
| --- | --- | --- |
| Fillet | Shift+F | Point or two curves, then radius. Later picks share it; one edit changes all. Too big shows red. Keeps a virtual sharp point |
| Chamfer | | Vertex or two edges; two distances (45° default); drag handle; same sharing rules |
| Trim | M | Click or drag across pieces; cut to nearest crossing, else delete. Also deletes loose points |
| Extend | X | Line or arc to the next boundary, or to the click; double-click an arc to complete it |
| Split | | Open curve needs 1 point, closed needs 2 |
| Offset | O | Curve or chain, distance, direction arrow (negative flips), drag or type |
| Slot | | Around lines, arcs, splines or loops; one width dimension, shared across a selection |
| Mirror | | Entities and a mirror line, plane, face or edge, in either order |
| Linear pattern | | 1 or 2 directions: count, spacing, angle; editable later; deleted instances stay gone; preview shows 10 |
| Circular pattern | | Count, angle (360° default, drag to open it), movable center |
| Transform | | Move, rotate, scale with the triad |
| Use (project) | U | Edges or silhouette edges of parts and sketches onto the plane; stays linked |
| Intersection | | Curve where a face or surface crosses the plane; stays linked |
| Insert DXF/DWG | | Choose units; optionally keep the file origin, else centered. First dimension scales it all |
| Insert image | | PNG, JPEG, GIF, BMP as a tracing underlay; drag to place, ratio kept; first dimension scales it |
| Wrap | | Sketch regions or faces onto a cylinder or cone: angle, U and V shift, anchor points; emboss, engrave, surface or split |
