# Patterns, booleans, planes and more

Onshape's tools, on the Design tool bar. The view shows the result before Accept. Behavior: [onshape/features-patterns.md](onshape/features-patterns.md), [onshape/references.md](onshape/references.md).

| Tool | What it does |
| --- | --- |
| Linear, circular, curve pattern | Repeats parts, or extrudes, cuts and holes of one part |
| Mirror | The same, across a plane or a flat face |
| Boolean | Union, subtract (with optional clearance for printed fits), intersect; keep tools |
| Split | Cuts a part with a plane or a face; keep one side or both |
| Transform (M) | Move with arrows, translate, rotate, scale, mate to mate, copy in place; optionally a copy |
| Delete part | Removes the picked parts |
| Plane | Offset, mid plane, three points, point normal, line angle, through point |
| Mate connector | A point with axes: for axes, planes, sketching and transforms |
| Variable | A named number or formula |
| Derived | A part of another project, or of a named version of it |
| Composite part | Several parts shown, hidden and exported (STEP) as one |

A box of parts lists only the picked ones. Click parts in the view, or search them by name.

## Moving with arrows

M, or "Move…" on a part, or "Move" on a composite part, puts arrows on what is picked.

- Arrows move along an axis, squares across a plane, the white ball freely. Rings rotate about X, Y and Z (applied in that order), as in Fusion.
- Values can be typed beside the arrows or in the panel. Snap is 1 mm (1/16 in) and 15°; Ctrl gives 0.1 mm and 1°.
- "Set pivot", or Alt+drag on the ball, puts the arrows on a corner, edge middle or circle center, to rotate about it.

## Kept in the recipe (format 7 and later)

- Patterns, booleans, splits, transforms, copies and derived parts are features: they can be suppressed, deleted and rolled back.
- A feature pattern follows the steps it repeats. A part made by a pattern, mirror or copy follows its source, which cannot be deleted before it.
- A boolean that does not keep its tools takes their features along. Splitting into both sides makes a second, independent part.
- Planes and mate connectors are listed in `references`. Sketches, splits, mirrors and axes taken from them follow when they change.
- A derived part keeps a snapshot; "Update" on the feature brings it in again.

## Where Tierra differs from Onshape

- No face patterns, "reapply features" or skipped instances. A pattern of whole parts only adds or makes new parts.
- Split takes planes and flat faces only. Transform has no "by line", and mate to mate only moves.
- No curve point or tangent planes.
- Variables have no type, and are not ordered among the features.
- Derived brings parts only, no sketches or planes.
