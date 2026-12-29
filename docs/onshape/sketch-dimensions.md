# Sketch: dimensions (D)

One tool; the picks and where you drag decide the type. Then a value box opens. **Tierra:** none (shapes store sizes).

| Picks | Result |
| --- | --- |
| Line | Length |
| Two lines | Distance (implies parallel), or angle if not parallel; drag picks the quadrant |
| Two points | Horizontal or vertical (drag straight), or direct distance (drag at an angle) |
| Circle | Diameter |
| Arc | Radius |
| Arc ends, then arc | Arc length |
| Spline points | Distance |
| Point and plane | Distance; the geometry moves, not the plane |
| Circle, point or line and a construction line | Distance; drag across the line for a diameter-style centerline value |

## Rules

- Driving (black, editable) or driven (gray, reference). Toggle from the context menu.
- A dimension that would over-define becomes driven.
- Negative values flip direction for distance, angle, line length and spline; not for radius, diameter, arc length.
- A new value moves both sides equally (not for radius and diameter).
- Double-click edits; Delete removes.
- Show dimensions on a closed sketch lets you edit them from the model.
