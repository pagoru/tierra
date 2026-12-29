# Create: extrude and revolve

## Extrude (Shift+E) — Tierra: yes

Input: sketch regions or planar faces (curves for surfaces). From an open sketch, all regions are preselected.

| Option | Values | Tierra |
| --- | --- | --- |
| Type, result, merge scope | See [features-basics.md](features-basics.md) | Yes |
| End | Blind, up to next, up to face, up to part, up to vertex, through all | Yes |
| End offset | Stop short of the target | Yes |
| Direction | Flip, or along a picked axis | Yes |
| Starting offset | Distance, or from a parallel entity | Distance only |
| Symmetric | Both sides (blind, through all) | Yes |
| Second end | Own end type and depth | Depth or through all |
| Draft | Angle per direction, sketch plane neutral | One angle |

## Revolve (Shift+W) — Tierra: yes

Input: regions, faces or curves, plus an axis (line, edge, circular edge or mate connector).

- Full 360° by default; else blind angle, symmetric, up to next/face/part/vertex, second end, offset in degrees.
- Solid, surface or thin; result and merge scope as usual.
