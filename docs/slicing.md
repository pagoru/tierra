# Slicing

Decided 2026-12-29: Tierra slices itself, with **libslic3r**, the core of [PrusaSlicer](https://github.com/prusa3d/PrusaSlicer), built into the app. Nothing else to install.

## License

libslic3r is AGPL-3.0, so Tierra is AGPL-3.0 too ([LICENSE](../LICENSE)). Whoever gets the app, or uses it over a network, must be able to get all of its source.

## Why libslic3r

| Option | Verdict |
| --- | --- |
| libslic3r (chosen) | Tested MINI+ profiles, writes Klipper G-code, gives layers, time and grams |
| [CuraEngine](https://github.com/Ultimaker/CuraEngine) (AGPL) | More work for good MINI+ profiles |
| PrusaSlicer or OrcaSlicer run as a separate program | No license change, but one more thing to install or download |
| Own slicer | Months of work |

## Plan

1. Build libslic3r and slice one part to Klipper G-code (not built yet).
2. Call it from the core through a thin C++ layer, as for OpenCascade.
3. Print tab: slice, show time and grams, send and start through [Moonraker](moonraker.md) (issue 0006).
