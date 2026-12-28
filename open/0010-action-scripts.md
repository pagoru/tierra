---
id: "0010"
type: feature
status: in-progress
priority: p1
area: cad
summary: Run TypeScript actions from script menus
assignee: "claude"
resolution: ""
created: 2026-12-28
---

## Description

Projects need TypeScript scripts that create and change parts, and that add their own menus to the app. This is the first slice of the scripting plan.

## Steps to reproduce

n/a

## Expected

A file in the project's `scripts/` folder exports an `action` or a `menu`. It shows in the app, asks for its parameters and runs in a sandbox in the CAD core. One run is one commit.

## Actual

n/a

## Environment

- Version / commit: v0.1.0
- OS and version: Linux
- Tool versions: n/a

## Acceptance criteria

- [ ] Menus in the top bar and on right-click of a part come from the scripts.
- [ ] Parameters (length, count, choice, text) are asked before a run.
- [ ] A run that fails changes nothing and names the script line.
- [ ] Scripts have no files, network or clock, and are stopped when they run too long.
- [ ] Editors get types from a `tierra.d.ts` in the project.
- [ ] Docs updated.

## Notes

Later issues: shared `tierra-settings` repo, views on the 3D view, feature, assembly and motion scripts, in-app editor.
