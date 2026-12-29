---
id: "0019"
type: feature
status: done
priority: p1
area: cad
summary: Sketches
assignee: ""
resolution: "PR #19"
created: 2026-12-29
---

## Description

Don't call it "new part" I just want to draw sketches, this sketches are just lines (we need to draw the lines inside) with acotations, we need to work on the accotations part, and not just rectangles or circles.
We first need to select the plane and have different tools, maybe a header for this part (a sub sub header) with tools like lin/mid-point line, corenr rectangle, center point rectangle, aligned rectangle... all the tools from https://cad.onshape.com/help/Content/Sketch/sketch_tools.htm
also I want to be able to see and toggle visibility the sketches on the parts side, so I can extrude (and use all the other tools  there)

## Steps to reproduce

n/a

## Expected

to  be able to sketch properly

## Actual

n/a

## Environment

- Version / commit: bb4c8fe
- OS and version: Fedora Linux 44 (KDE Plasma Desktop Edition)
- Tool versions: n/a
- Tab: Design
- Project: test
- Place: Left panel › New part

## Acceptance criteria

- [x] Works as described, with tests.
- [x] Docs updated.

## Notes

Not in PR #19: text, use/project, intersection and DXF import tools; coincident, concentric, tangent, midpoint and symmetric constraints; sketching on a face; formulas in sketch dimensions.
