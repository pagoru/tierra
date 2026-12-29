---
id: "0008"
type: feature
status: done
priority: p2
area: geometry
summary: Rebuild a 50-feature part in under 200 ms
assignee: ""
resolution: "PR #35"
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

- [x] A change to any feature of the 50-feature test part shows in under 200 ms.
- [x] Failures still name the feature that failed.
- [x] Docs updated.

## Notes

Release mode, cloud container: build from nothing 1.24 s to under 0.2 s; change to the last feature 0.23 s to 0.09 s; a change with saving (plain git) 0.12 to 0.21 s, the upper end for the first or a middle feature.
