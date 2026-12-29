# Curves and surfaces

As in [Onshape](onshape/features-direct.md): the two menus on the Design tool bar. Pick in the view or in the list, check the preview, Accept. Right-click one in the list to edit, rename, hide or delete it.

| Curves | Surfaces |
| --- | --- |
| Helix, 3D fit spline, projected, bridging, composite, intersection, trim, isocline, offset, isoparametric, edit, routing | Offset, boundary, fill, ruled, constrained, move boundary, mutual trim |

## How they are kept

`bodies` in `tierra.json` (format 5): the tool, the picks and the typed values. They are built again from that, after the parts. A body can use sketches, parts and the bodies before it. Built in `app/cad/src/body.rs` and `app/cad/occ/geo.inc`.

## Limits

- Parts cannot yet use a curve or a surface (no thicken, sweep or loft).
- They are not in STEP exports.
- Points of splines, routes and constrained surfaces are typed, not picked.
- Isoclines are made of short straight pieces.
- Constrained surfaces take points, not meshes.
- A picked face or edge is found again by a point on it, so a large change to a part can lose it.
