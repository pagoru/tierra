---
id: "0011"
type: feature
status: in-progress
priority: p1
area: app
summary: Give each tab its own history, with rollback, forward and versions
assignee: "claude"
resolution: ""
created: 2026-12-28
---

## Description

Each step of a project has a different history: the design, the assembly, the prints. The one undo button mixes them. Projects also need named versions to start a branch from.

## Steps to reproduce

n/a

## Expected

A bar under the header shows the open tab's own history. Design and Assembly can roll back and forward, each on its own. A version (git tag) can be created, opened and branched from.

## Actual

n/a

## Environment

- Version / commit: v0.1.0
- OS and version: Linux
- Tool versions: n/a

## Acceptance criteria

- [ ] Rolling back Design leaves the Assembly as it is, and the other way around.
- [ ] No rollback in Print. It shows the saved files until printing is built (0006).
- [ ] Versions can be created, opened and branched from.
- [ ] Projects from v0.1.0 keep their history.
- [ ] Docs updated.

## Notes

Approved mock: the Tierra mock of 2026-12-28.
