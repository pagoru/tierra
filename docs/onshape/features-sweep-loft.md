# Create: sweep, loft, thicken, enclose, rib

**Tierra:** all five, see [solids.md](../solids.md).

## Sweep

Profile (regions, faces, curves) along a path (sketch, curves, edges). A profile mid-path sweeps both ways.

- Profile control: none, keep orientation, lock faces, lock direction.
- Twist by turns, angle or pitch; end scale.
- Opposite direction, extend to full path, trim ends (thin).

## Loft

Two or more ordered profiles (sketch, face, edge or point), single contour each.

- Start and end condition: normal or tangent to profile, match tangent or curvature, along a direction; magnitude.
- Guide curves (G1, touching each profile) with the same continuity choices; trim guides and profiles.
- Path (centerline) with section count.
- Connections: pair vertices to control twist. Isocurve preview.

## Thicken

Face, surface or sketch to solid: one or two thicknesses, or mid-plane. Keep tools option.

## Enclose

Solid from the space bounded by intersecting planes, surfaces and parts. Keep tools option.

## Rib

Sketch lines become thin walls: target parts, thickness, parallel or normal to the sketch plane, draft, extend lines to the part, merge or separate.
