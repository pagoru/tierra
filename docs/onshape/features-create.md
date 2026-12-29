# Create: extrude and revolve

## Extrude (Shift+E) — Tierra: partial

Input: sketch regions or planar faces (curves for surfaces). From an open sketch, all regions are preselected.

| Option | Values | Tierra |
| --- | --- | --- |
| Type, result, merge scope | See [features-basics.md](features-basics.md) | Add, Cut |
| End | Blind, up to next, up to face, up to part, up to vertex, through all | Blind |
| End offset | Stop short of the target | No |
| Direction | Flip, or along a picked axis | No |
| Starting offset | Distance, or from a parallel entity | Height only |
| Symmetric | Both sides (blind, through all) | No |
| Second end | Own end type and depth | No |
| Draft | Angle per direction, sketch plane neutral | No |

## Revolve (Shift+W) — Tierra: no

Input: regions, faces or curves, plus an axis (line, edge, circular edge or mate connector).

- Full 360° by default; else blind angle, symmetric, up to next/face/part/vertex, second end, offset in degrees.
- Solid, surface or thin; result and merge scope as usual.
