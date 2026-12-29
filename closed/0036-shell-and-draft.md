---
id: "0036"
type: feature
status: done
priority: p2
area: cad
summary: Shell picked faces, and Draft
assignee: ""
resolution: "PR #28 and #41"
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Shell, Draft.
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

- [x] Shell, with tests.
- [x] Draft, with tests.
- [x] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.

PR #28: shell of picked faces (inward only) is on the tool bar. Left: draft, shell outward.

PR #41: built for printing, with fewer options than Onshape; what is left out is in `docs/features.md`.
