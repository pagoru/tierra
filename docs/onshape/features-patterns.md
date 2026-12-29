# Patterns, mirror, boolean, split, transform

**Tierra:** none (the assembly has copies only).

## Patterns

Seeds: parts, features or faces. Result: new, add, remove, intersect, with merge scope. Skip single instances. "Reapply features" rebuilds each instance with its end conditions.

| Pattern | Inputs |
| --- | --- |
| Linear | Direction, spacing, count (includes seed), centered, second direction |
| Circular | Axis, angle, count, equal spacing, centered |
| Curve | Path, count, equal or fixed spacing; tangent, normal to face or locked |
| Mirror | Plane, face or mate connector (no skip) |

## Boolean

Union, subtract (targets, optional clearance offset on chosen faces or all), intersect; keep tools. The offset suits printed fits.

## Split

Part by plane, surface, face or mate connector: trim to face, keep tools, keep one or both sides. Face split also by projected sketch curves. Useful for splitting a part to fit the bed.

## Transform

Parts: translate by line, distance or XYZ; mate to mate; rotate about an axis; copy in place; scale (uniform or per axis); optional copy.

## Delete part

A step in the list, so it can be undone.
