# Sketch mode

A sketch is a set of curves on one plane, with constraints and dimensions. It is its own entry in the feature list. **Tierra:** partial (rectangles and circles inside an extrude, top view only).

| Item | Behavior | Tierra |
| --- | --- | --- |
| Plane | Default plane, part face, or mate connector (its own axes) | No (height only) |
| Accept / cancel | Check keeps, X discards; a discard can be restored from a toast | Partial |
| Imprinting | On a face, the face edges split the sketch into regions; checkbox turns it off | No |
| Regions | Closed areas are shaded and pickable by features | No |
| Show constraints / errors / expressions | Checkboxes in the sketch dialog; expressions reset on reopen, 70 characters max | No |
| Colors | Blue: free. Black: fully defined. Red: conflict. Free points win picking over defined ones | No |
| Line styles | Solid; construction dashed; hidden-by-model lighter; distinct active, selected, inactive | No |
| Transform | Triad: move, rotate, scale, movable snap point; Enter commits, Esc cancels. 90/270° swaps horizontal and vertical; directed dimensions are replaced | No |
| Copy and paste | Copy a sketch from the list; paste into another sketch, plane or project | No |
| Derive | Insert a linked sketch from another studio; follows edits | No |
| Hide all sketches | Shift+H | No |
| Tool shortcut palette | S, customizable | No |
| Search tools | Alt+C | Partial (double Shift search) |
| Esc | Leaves the tool | No |
| Sketch to feature | Extrude or Revolve from the sketch toolbar accepts the sketch and selects all regions | No |
| Comments | On a sketch or dimension | Skip |

## Typing while drawing

- After placing a shape, value boxes open: type a number or expression, Enter. That adds a driving dimension; ignoring it adds none. **Tierra:** partial (side panel fields).
- `=#name` uses a variable while drawing; `#name` in an existing dimension.
- Alt+arrows move between boxes.
- Alt held while drawing a rectangle makes it a square.
- Math and trigonometry work in every numeric field. **Tierra:** partial (+ - * / and variables).
