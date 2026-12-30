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

The view cube looks from the face, edge or corner that is clicked, and turns the view when dragged.

The bar at the bottom holds the views, the projection (orthographic or perspective), the style (shaded with edges, shaded, hidden edges visible, translucent), the orbit (around the screen's axes, or keeping z up), dimensions and fit. Each choice has an icon, and its button shows the icon of what is picked. The views button names the standard view looked at, and says Views once it is turned by hand. The menus are glass, like the panels. The choices last until the app is closed.

**Dimensions** (Design, on at start) shows or hides the sizes over the model: each part's width, depth and heights between flat faces, the diameters of holes and bosses, the radii of rounded edges, the dimensions of the visible [sketches](sketches.md) and those of script views. Unlike Onshape, which shows them one sketch at a time. They are always shown while a sketch is edited.

## Layout

The view fills the window, and the bars and panels float over it on glass. A tilt-shift blur starts at the top and bottom edges of the window, also under the issues panel; dimensions and names blur with it. `[` or the arrow on the left panel hides it. The panel on the right shows only while something is picked or a tool runs, as in Fusion. Everything that floats is that glass, here and on the other screens: menus, dialogs, popups and the start screen's cards (`app/client/glass.css`). Center popups with auto margins, not `translateX(-50%)`, which WebKitGTK draws blurry. Colors, glass and blur are in [Settings](settings.md) under Appearance.

## Tools

Handles and picked edges have a thin line of a darker shade around them, and the red handle is a deep red, so that they show on a part of their own color.

The [feature tools](features.md) are on the tool bar. Each group shows its last used tool, also after a restart; ▾ lists the others. Pick edges or faces and then the tool, or the tool first. The model shows the result before Accept. Fillet is also Shift+F.

Code: `app/client/view/`, `app/client/design/` and `app/client/scene.ts`.
