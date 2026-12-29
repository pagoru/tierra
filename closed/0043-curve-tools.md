---
id: "0043"
type: feature
status: done
priority: p3
area: cad
summary: 3D curve tools
assignee: ""
resolution: "PR #37"
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Helix, 3D fit spline, Projected curve, Bridging curve, Composite curve, Intersection curve, Trim curve, Isocline, Offset curve, Isoparametric curve, Edit curve, Routing curve.
Behavior is described in `docs/onshape/references.md` on `master`.

## Steps to reproduce

n/a

## Expected

Each tool is on the Design tool bar and works as in Onshape. Ask before building whether to match it or differ, and mock it first.

## Actual

Not built, or only a simpler version on a part.

## Environment

- Version / commit: ada8050
- OS and version: n/a
- Tool versions: n/a

## Acceptance criteria

- [x] Helix, with tests.
- [x] 3D fit spline, with tests.
- [x] Projected curve, with tests.
- [x] Bridging curve, with tests.
- [x] Composite curve, with tests.
- [x] Intersection curve, with tests.
- [x] Trim curve, with tests.
- [x] Isocline, with tests.
- [x] Offset curve, with tests.
- [x] Isoparametric curve, with tests.
- [x] Edit curve, with tests.
- [x] Routing curve, with tests.
- [x] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.
