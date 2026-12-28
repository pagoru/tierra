---
id: "0008"
type: feature
status: open
priority: p2
area: geometry
summary: Rebuild a 50-feature part in under 200 ms
assignee: ""
resolution: ""
created: 2026-12-28
---

## Description

A part with 50 features takes 1.4 s to build from nothing and 0.3 s after a change to its last feature, measured in a cloud container in release mode (`fifty_features` in app/cad/tests/solids.rs). Ideas: cut neighboring holes in one step, check validity once at the end, and do not build twice when a feature is added (once to check it, once to show it).

## Steps to reproduce

n/a

## Expected

See the acceptance criteria.

## Actual

n/a

## Environment

n/a

## Acceptance criteria

- [ ] A change to any feature of the 50-feature test part shows in under 200 ms.
- [ ] Failures still name the feature that failed.
- [ ] Docs updated.

## Notes
