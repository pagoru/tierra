# Build order

Proposed, not approved. Each step is usable alone.

| # | Step | Why here |
| --- | --- | --- |
| 1 | Pick faces, edges, vertices in the 3D view; selection rules | Everything below needs it |
| 2 | Sketch on planes and faces: line, arcs, rectangles, circle, construction, snapping, typed values | Core drawing (issue 0019) |
| 3 | Constraint solver, constraints, dimensions, colors | Makes sketches parametric |
| 4 | Regions, Use, trim, extend, offset, fillet, chamfer, mirror, patterns | Daily editing |
| 5 | Extrude options (new/add/remove/intersect, symmetric, through, up to, draft, thin), revolve | Most parts need only these |
| 6 | Fillet and chamfer on picked edges, shell on picked faces, hole options and clearance sizes | Finishing |
| 7 | Feature list: rename, reorder, suppress, folders, errors, roll to here | Editing history |
| 8 | Planes, mirror, patterns, boolean with clearance, split, transform | Multi-part work |
| 9 | Measure, section view, views and keys | Checking before printing |
| 10 | Sweep, loft, helix, modeled threads, rib, draft, text, slot, spline, ellipse, polygon, conic, Bezier | Shapes |
| 11 | STEP and DXF import, 3MF export, direct editing | Other people's files |
| 12 | Configurations, surfaces, sheet metal, frames | Only if wanted |

## Choices to make before step 3

- Solver: write our own, or bind an existing library (SolveSpace's is GPL-3; check licenses).
- Picks must survive edits: OpenCascade needs stable naming of faces and edges. Tierra picks edges by position group today to avoid this.

Both are guesses from how the app is built now and need a proof test.
