---
id: "0024"
type: bug
status: done
priority: p3
area: app
summary: when closing app it says it crashed
assignee: ""
resolution: "PR #22"
created: 2026-12-29
---

## Description

when closing app it says it crashed

## Steps to reproduce

n/a

## Expected

when closing app, dont show it had an error and crashes, because its not true

## Actual

n/a

## Environment

- Version / commit: ada8050
- OS and version: Fedora Linux 44 (KDE Plasma Desktop Edition)
- Tool versions: n/a
- Tab: Design
- Project: test

## Acceptance criteria

- [ ] Works as described, with tests.
- [ ] Docs updated.

## Notes

n/a

Cause not reproduced (PR #22 is the likely fix). Reopen if it still says it crashed; `coredumpctl info` then shows which process.
