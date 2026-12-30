# Slicing

Decided 2026-12-29: Tierra slices itself, with **libslic3r**, the core of [PrusaSlicer](https://github.com/prusa3d/PrusaSlicer), built into the app. Nothing else to install.

## License

libslic3r is AGPL-3.0, so Tierra is AGPL-3.0 too ([LICENSE](../LICENSE)). Whoever gets the app, or uses it over a network, must be able to get all of its source. The docs and the logo are [CC BY-SA 4.0](LICENSE).

## Why libslic3r

| Option | Verdict |
| --- | --- |
| libslic3r (chosen) | Tested MINI+ profiles, writes Klipper G-code, gives layers, time and grams |
| [CuraEngine](https://github.com/Ultimaker/CuraEngine) (AGPL) | More work for good MINI+ profiles |
| PrusaSlicer or OrcaSlicer run as a separate program | No license change, but one more thing to install or download |
| Own slicer | Months of work |

## Plan

1. Done: libslic3r builds and slices a Tierra part to Klipper G-code.
2. Done: `app/slicer/` is our own small program around libslic3r, and `app/cad/src/slicer.rs` runs it.
3. Not built: Print tab (slice, time and grams, send and start through [Moonraker](moonraker.md), issue 0006), and shipping the slicer in releases and CI.

## Build it

`sh app/slicer/build.sh <work folder>`, with the packages in `app/slicer/apt.txt` (Ubuntu 24.04, about 10 minutes on 4 cores). It gets PrusaSlicer 2.9.8, builds `tierra-slice` and writes the MINI+ settings to `mini.ini`. Point `TIERRA_SLICER` at the program.

A separate program rather than linked into the app: a crash in the slicer does not take Tierra down, and it is only rebuilt when it changes.

## Settings

PrusaSlicer's `0.20mm QUALITY @MINI` with Generic PLA, for Klipper (`app/slicer/profile.py`). The start and end G-code are our own and minimal: no bed leveling, and not tried on a printer.
