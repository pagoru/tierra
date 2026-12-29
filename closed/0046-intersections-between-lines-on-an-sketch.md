---
id: "0046"
type: bug
status: done
priority: p2
area: cad
summary: intersections between lines on an sketch
assignee: ""
resolution: "PR #27"
created: 2026-12-29
---

## Description

when lines intersect  on an sketch, separate them, so when deleting one line are really two lines

![](../images/0046-1.png)

![](../images/0046-2.png)

## Steps to reproduce

n/a

## Expected

intersected lines are not X number of lines same as intersections + 1.

## Actual

intersections doesnt matter

## Environment

- Version / commit: ada8050
- OS and version: Fedora Linux 44 (KDE Plasma Desktop Edition)
- Tool versions: n/a
- Tab: Design
- Project: test
- Place: 3D view › div

## Acceptance criteria

- [x] Works as described, with tests.
- [x] Docs updated.

## Notes

n/a
