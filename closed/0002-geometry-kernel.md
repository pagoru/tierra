---
id: "0002"
type: feature
status: done
priority: p1
area: geometry
summary: Build solids with OpenCascade and draw them
assignee: ""
resolution: "PR #3"
created: 2026-12-28
---

## Description

Prove the geometry stack: build a plate with holes in Rust, fillet one edge, send the mesh to three.js. Depends on 0001.

## Steps to reproduce

n/a

## Expected

See the acceptance criteria.

## Actual

n/a

## Environment

n/a

## Acceptance criteria

- [x] A filleted plate shows in the viewport.
- [x] Its volume matches a hand calculation within 0.1%.
- [x] It exports to STEP.
- [x] Docs updated.

## Notes

n/a
