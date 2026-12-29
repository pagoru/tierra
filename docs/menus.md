# Right-click menus

The app has its own menus, modeled on Onshape's. The web view's menu (with Reload) is off; text boxes and selected text keep it, for Cut, Copy and Paste.

| Right-click | Items |
| --- | --- |
| Project (card, header) | Open, rename, description, duplicate, open folder, copy path, move to trash |
| Sketch | Edit, extrude, rename, view normal to, hide, hide others, show all, delete |
| Part | Rename, material, color, export STL or STEP, zoom to, hide, hide others, show all, [script actions](scripts.md), delete |
| Feature | Edit, rename, suppress, roll back to here, delete |
| Variable | Rename (formulas follow), copy name or value, delete |
| History step | Go back to here, branch from here, name this version, show in version tree |
| 3D view | On a face, edge, region, plane or part: its actions, with fillet, chamfer, shell and hole. Elsewhere: new sketch, extrude, zoom to fit, views, show all |

A right **drag** still turns the view: the menu opens only if the pointer did not move.

## Where Tierra differs from Onshape

- Features are listed per part, so their menu is in the right panel.
- Roll back to here suppresses the later features of that part. It is saved, unlike Onshape's rollback bar.
- No folders, dependencies, appearance panel, isolate or transparency.

## Inside

`app/client/ContextMenu.tsx` draws one menu at a time: `openMenu(at, items)`, or `menuFor(items)` as an `onContextMenu`. It also asks for a name (`askText`) or a yes (`askYes`).

## Dialogs

Dialogs and Settings close on Esc or a press outside, and what was typed and not saved is dropped. In Filament's spool form, that goes back to the shelf. With Settings to the side (**See on app**), a press outside works on the app and Settings stays.
