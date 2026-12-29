# Decisions

## Decided

- **Name:** Tierra.
- **Process:** the [agent-git-interface](https://github.com/pagoru/agent-git-interface) pattern.
- **Focus:** a deep CAD side from the start, with many parts and materials.
- **Printer:** MINI+ with Klipper, through Moonraker ([printer.md](../printer.md)). Was stock firmware and PrusaLink until 2026-12-29.

- **Slicing:** libslic3r built into Tierra, which makes Tierra AGPL-3.0 (2026-12-29, [slicing.md](../slicing.md)).
- **First version** (asked for on 2026-12-28): app and geometry as below.

| Topic | Built with | Why |
| --- | --- | --- |
| App | Rust + Tauri 2, React | Same as Brisa |
| Geometry | OpenCascade, through our own thin C++ layer | True solids: fillets, booleans, STEP |
| Drawing | three.js | Draws the meshes that the geometry side sends |
| Projects | One git repo each, one commit per change | Versions, branches, rollback and forward |

## Proposed, waiting for approval

| Topic | Proposal | Why |
| --- | --- | --- |
| Printing | Moonraker over the local network | Klipper's API: status, control, files |

See [moonraker.md](../moonraker.md) for what is built.

## Open

- Which Linux distribution and graphics card? The 3D view is only tested without a GPU.
- Which CAD tools come first?
- Do materials need strength simulation?
