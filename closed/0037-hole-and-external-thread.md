---
id: "0037"
type: feature
status: done
priority: p2
area: cad
summary: Hole and External thread
assignee: ""
resolution: "PR #41"
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Hole, External thread.
Behavior is described in `docs/onshape/features-holes.md` on `master`.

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

- [x] Hole, with tests.
- [x] External thread, with tests.
- [x] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.

PR #41: built for printing, with fewer options than Onshape; what is left out is in `docs/features.md`.
