# Making solids

Extrude (Shift+E), Revolve (Shift+W), Sweep, Loft, Thicken, Enclose and Rib, after [Onshape's](onshape/features-create.md).

## In the app

- Pick a tool, then fill its boxes: the lit box takes the next clicks in the view. The result shows before **Accept**.
- Profiles are regions of sketches and flat faces. A sketch in the list stands for all of its regions.
- **New**, **Add**, **Remove** or **Intersect**, with a merge scope.
- Clicking the feature of a part opens the same dialog again.
- **Solid**, **Thin** (one side, two sides or mid-plane) or **Surface**. A surface is a part with no inside: it can be thickened or used to enclose, not printed or exported.

## Options

| Tool | Options |
| --- | --- |
| Extrude | Blind, up to next, face, part or vertex with end offset, through all; symmetric, second end, starting offset, direction, draft; drag arrow for depth |
| Revolve | About X, Y, Z, a sketch line or a straight edge; full, angle or up to; symmetric, second angle |
| Sweep | Along a sketch or edges; keep orientation, lock faces or direction; twist, end scale; full path |
| Loft | Two or more profiles; normal, tangent or direction at both ends; centerline path; pairing turn |
| Thicken | Faces and surfaces; two thicknesses or mid-plane |
| Enclose | Planes, faces (their whole planes) and parts |
| Rib | Lines of a sketch, in its plane or normal to it; draft, extend, merge |

## Differences from Onshape

- No loft guides, match tangent or curvature, or point profiles. Conditions and turn work with two profiles.
- Thin needs a closed outline.
- No starting offset from an entity, sweep trim ends, or keep tools option (Tierra keeps them).
- Up to face stops at the face's whole plane for an extrude, and at its part for a revolve.
- A twisted sweep is fitted through sections, so it is accurate to about 0.1%.

## Code

| Where | What it does |
| --- | --- |
| `app/cad/src/make.rs` | The features and how each builds its shape |
| `app/cad/occ/occ.cpp` | The OpenCascade calls |
| `app/client/design/make.ts`, `MakePanel.tsx` | The dialog |
| `app/cad/tests/make.rs` | Volumes worked out by hand |
