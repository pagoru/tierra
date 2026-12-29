---
id: "0035"
type: feature
status: open
priority: p1
area: cad
summary: Fillet, Chamfer and Face blend on picked edges and faces
assignee: ""
resolution: ""
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Fillet, Chamfer, Face blend.
Behavior is described in `docs/onshape/features-edges.md` on `master`.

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

- [ ] Fillet, with tests.
- [ ] Chamfer, with tests.
- [ ] Face blend, with tests.
- [ ] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.

PR #28: fillet and chamfer on picked edges and faces are on the tool bar. Left: face blend and the other Onshape options.
