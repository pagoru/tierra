---
id: "0042"
type: feature
status: done
priority: p3
area: cad
summary: Surface tools
assignee: ""
resolution: "PR #37"
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Offset surface, Boundary surface, Fill, Ruled surface, Constrained surface, Move boundary, Mutual trim.
Behavior is described in `docs/onshape/features-direct.md` on `master`.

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

- [x] Offset surface, with tests.
- [x] Boundary surface, with tests.
- [x] Fill, with tests.
- [x] Ruled surface, with tests.
- [x] Constrained surface, with tests.
- [x] Move boundary, with tests.
- [x] Mutual trim, with tests.
- [x] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.
