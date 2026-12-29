# Patterns, booleans and transforms

Onshape's tools, on the Design tool bar. Pick parts in their panel or in the view; the view shows the result before Accept. Behavior: [onshape/features-patterns.md](onshape/features-patterns.md).

| Tool | What it does |
| --- | --- |
| Linear, circular, curve pattern | Repeats parts, or extrudes, cuts and holes of one part |
| Mirror | The same, across a plane or a flat face |
| Boolean | Union, subtract (with optional clearance for printed fits), intersect; keep tools |
| Split | Cuts a part with a plane or a face; keep one side or both |
| Transform | Translate, rotate, scale, copy in place; optionally a copy |
| Delete part | Removes the picked parts |

## Kept in the recipe

- Each is a feature of a part (`pattern`, `boolean`, `split`, `transform`, `copy`), so it can be suppressed, deleted and rolled back. Format 5.
- A feature pattern follows changes to the steps it repeats, and variables.
- A part made by a pattern, mirror or copy follows its source, which therefore cannot be deleted before it.
- A boolean that does not keep its tools takes their features along.
- Splitting into both sides makes a second, independent part.

## Where Tierra differs from Onshape

- No face patterns, "reapply features" or skipped instances.
- A pattern of whole parts adds or makes new parts: no remove or intersect result. Use Boolean.
- Split takes planes and flat faces, not surfaces or sketch curves, and does not split single faces.
- Transform has no "by line" or "by mate connectors".
