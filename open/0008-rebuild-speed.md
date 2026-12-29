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

2026-12-29, paused with work in progress on branch `claude/project-thread-8jfwtz` (no PR). Release mode, cloud container:

| 50-feature part | Before | After |
| --- | --- | --- |
| Build from nothing (core) | 1.24 s | 0.18 s |
| Change the last feature (core) | 0.23 s | 0.09 s |
| Add or change a feature through `Home::run` | not measured | 0.39 to 0.50 s |

Done: non-overlapping holes cut in one step, Delabella for the screen mesh, Gauss-Kronrod volume, checks and previews reuse cached solids. `npm test` and clippy passed; the window test was not run.

Left: find the rest of the time in `Home::run` (likely save, git and reopening; not profiled), and update docs/architecture.md.
