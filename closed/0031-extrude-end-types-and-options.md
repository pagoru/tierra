---
id: "0031"
type: feature
status: done
priority: p2
area: cad
summary: Extrude: up to, symmetric, second end, draft, thin, surface
assignee: ""
resolution: PR #40
created: 2026-12-29
---

## Description

TODO tool from Onshape's feature tool bar, for the Design tab: Up to next, face, part and vertex, with end offset, Symmetric and second end, Starting offset and direction along a picked axis, Draft, Thin and surface creation types.
Behavior is described in `docs/onshape/features-create.md`, `docs/onshape/features-basics.md` on `master`.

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

- [ ] Up to next, face, part and vertex, with end offset, with tests.
- [ ] Symmetric and second end, with tests.
- [ ] Starting offset and direction along a picked axis, with tests.
- [ ] Draft, with tests.
- [ ] Thin and surface creation types, with tests.
- [ ] Docs updated.

## Notes

Onshape: https://cad.onshape.com/help/Content/PartStudio/feature_tools.htm. Related: 0028.
