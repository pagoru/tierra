---
id: "0041"
type: feature
status: done
priority: p3
area: cad
summary: Direct editing: move, delete and replace face, modify fillet
assignee: ""
resolution: "PR #41"
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Move face, Delete face, Replace face, Modify fillet.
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

- [x] Move face, with tests.
- [x] Delete face, with tests.
- [x] Replace face, with tests.
- [x] Modify fillet, with tests.
- [x] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.

PR #41: built for printing, with fewer options than Onshape; what is left out is in `docs/features.md`.
