# Frames and sheet metal

As in Onshape, from the two menus on the Design tool bar. Unlike [curves and surfaces](surfaces.md), these make real parts, so they export and print.

| Tool | Behavior |
| --- | --- |
| Frame | A square tube, round tube or angle along the lines of a sketch, with miter or butt corners. The part shows its cut list |
| End cap | A plate over each picked end face |
| Gusset | A triangle between two faces that make a corner |
| Sheet metal | The first wall, from the closed regions of a sketch |
| Flange | A bend at a picked edge, to the side of that edge, and a wall after it |
| Hem | A flange of 180° |
| Jog | Two right angles that step the wall over |

Right-click a sheet metal part to export its flat pattern as STL or STEP. It uses the K factor. Holes and other steps cannot be laid flat yet; flanges and hems can.

## Not built yet

Frame trim (use the corner types), bend at a sketch line, corner relief, form, sheet metal loft, and converting a solid part. A tab is an extrude with Add.
