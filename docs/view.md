# The 3D view

As in [Onshape](onshape/view.md), with these choices.

| Action | How |
| --- | --- |
| Turn | Drag with the left or right button, or the arrows (15°, Shift 90°, Ctrl 5°) |
| Move | Drag with the middle button, or Ctrl and the right one |
| Zoom | Wheel, towards the pointer |
| Pick | Click |
| All in view | F |
| Front, back, left, right, top, bottom, isometric | Shift+1 to 7, or the Views menu |

The view cube looks from the face, edge or corner that is clicked, and turns the view when dragged. The house under it goes to isometric.

The bar at the bottom holds the views, the projection (orthographic or perspective), the style (shaded with edges, shaded, hidden edges visible, translucent), the orbit (around the screen's axes, or keeping z up) and fit. The choices last until the app is closed.

## Tools

Hole, fillet, chamfer and shell are on the tool bar. Pick edges or faces and then the tool, or the tool first. The model shows the result before Accept. Fillet is also Shift+F. A hole goes down from a top face. A shell is inward.

Code: `app/client/view/`, `app/client/design/` and `app/client/scene.ts`.
