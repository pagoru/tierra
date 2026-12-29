# Sketch: drawing tools

Each tool works by clicks, or press-drag-release. Tierra has only corner rectangle and circle (drag), with the cutout flag.

| Tool | Key | Input | Typed after | Tierra |
| --- | --- | --- | --- | --- |
| Line (chains) | L | Click points; drag for one segment | Length | No |
| Midpoint line | | Middle, then one end | | No |
| Corner rectangle | G | Two opposite corners | Width, height | Partial |
| Center rectangle | R | Center, corner | Width, height | No |
| Aligned rectangle | | Two ends of one side, then height | Width, height | No |
| Center circle | C | Center, radius | Diameter | Partial |
| 3-point circle | | Three points on it | Diameter | No |
| Ellipse | | Center, first axis, second axis | Both diameters | No |
| 3-point arc | A | Start, end, bulge; snaps to semicircle | Radius | No |
| Tangent arc | Shift+A | From a line or arc end | Radius | No |
| Center arc | | Center, start, end | Radius | No |
| Elliptical arc | | Center, axis, start, end on a temporary ellipse; snaps to axis points | Both diameters | No |
| Conic | | Start, end, control point; rho <0.5 ellipse, 0.5 parabola, >0.5 hyperbola | Rho | No |
| Inscribed / circumscribed polygon | | Center, size, then side count 3 to 50 (drag or type); guide circle is construction | Sides, diameter | No |
| Spline | | Click points, double-click ends; close on first point; drag points and tangent handles | | No |
| Bezier | | Control polygon points; degree editable, max 15; cannot close | Degree | No |
| Spline control point | | Adds a point to a spline or Bezier | | No |
| Point | Shift+S | Click | | No |
| Text (250 chars) | | Drag a box: font, bold, italic, flips, variables in an expression; extrudable | String | No |
| Construction | Q | Toggles selection, or draws the next shapes as construction | | No |

## Line and arc switching

While chaining lines, Shift+A (or hovering back over the last end) draws one tangent arc, then returns to Line.

## Text rules

Horizontal constraint on the baseline by default; resize or rotate by fixing a corner and dragging; no sketch pattern or mirror of text (pattern the feature instead).
