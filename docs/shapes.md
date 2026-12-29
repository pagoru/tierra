# Patterns, booleans, planes and more

Onshape's tools, on the Design tool bar. The view shows the result before Accept. Behavior: [onshape/features-patterns.md](onshape/features-patterns.md), [onshape/references.md](onshape/references.md).

| Tool | What it does |
| --- | --- |
| Linear, circular, curve pattern | Repeats parts, or extrudes, cuts and holes of one part |
| Mirror | The same, across a plane or a flat face |
| Boolean | Union, subtract (with optional clearance for printed fits), intersect; keep tools |
| Split | Cuts a part with a plane or a face; keep one side or both |
| Transform | Translate, rotate, scale, mate to mate, copy in place; optionally a copy |
| Delete part | Removes the picked parts |
| Plane | Offset, mid plane, three points, point normal, line angle, through point |
| Mate connector | A point with axes: for axes, planes, sketching and transforms |
| Variable | A named number or formula |
| Derived | A part of another project, or of a named version of it |
| Composite part | Several parts shown, hidden and exported (STEP) as one |

A box of parts lists only the picked ones. Click parts in the view, or search them by name.

## Kept in the recipe (format 7)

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
