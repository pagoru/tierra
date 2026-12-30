---
id: "0074"
type: bug
status: done
priority: p1
area: app
summary: Menus, dialogs and cards do not follow the glass style
assignee: "claude"
resolution: "PR #70"
created: 2026-12-30
---

## Description

The header menus, right-click menus, dialogs and home cards are opaque, project cards have uneven padding, and some popups have blurry text.

## Steps to reproduce

1. Open the project menu, a dialog, or the start screen.

## Expected

One glass style, even spacing, sharp text.

## Actual

Opaque surfaces, cramped cards, popups centered on half a pixel.

## Environment

- Version / commit: 3f50008
- OS and version: Fedora Linux 44
- Tool versions: n/a

## Acceptance criteria

- [x] Floating surfaces are glass, as in the approved mock.
- [x] Popup text is sharp.
- [x] Docs updated.

## Notes

n/a
