# Feature dialogs and the feature list

Behavior shared by all 3D tools. **Tierra:** partial.

| Item | Behavior | Tierra |
| --- | --- | --- |
| Dialog | Selection fields and value fields, Tab moves, Enter accepts, Esc cancels; title red while incomplete or failing | Partial |
| Selections | Highlighted field takes picks from the 3D view; X removes; clear all; drag to reorder where order matters | No picking |
| Preview | Live, with an opacity slider | No |
| Editing | Model rolls back to the feature; "Final" shows the end result | No |
| Missing references | Shown red, can be cleared | No |
| Values | Units typed with the value; variables; checkboxes can take expressions | Partial (mm, variables) |
| Manipulators | Drag arrows for depth, angle, radius | No |
| Undo/redo | Inside the dialog and after closing | Partial (history steps) |
| Toolbar | S shortcut palette, Alt+C search, customizable | Partial |

## Common options

- **Creation type** (Extrude, Revolve, Sweep, Loft): Solid, Surface or Thin (thickness one side, two sides or mid-plane). Last choice is remembered.
- **Result:** New part, Add, Remove, Intersect.
- **Merge scope:** which parts Add/Remove/Intersect touch; "merge with all"; empty scope is an error.
- **Tierra** has these; see [solids.md](../solids.md).
