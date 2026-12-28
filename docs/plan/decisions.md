# Decisions

## Decided

- **Name:** Tierra.
- **Process:** the [agent-git-interface](https://github.com/pagoru/agent-git-interface) pattern.
- **Focus:** a deep CAD side from the start, with many parts and materials.
- **Printer:** MINI+ on Wi-Fi, stock firmware, PrusaLink first ([printer.md](../printer.md)).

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
| Slicing | PrusaSlicer, run as a separate program | Proven Mini profiles |
| Printing | PrusaLink over the local network | Uploads and starts a print in one request |

PrusaLink upload, from its [API spec](https://github.com/prusa3d/Prusa-Link-Web/blob/master/spec/openapi.yaml): `PUT /api/v1/files/{storage}/{path}` with digest auth and `Print-After-Upload: ?1`. Not tested on a Mini yet.

## Open

- Which Linux distribution and graphics card? The 3D view is only tested without a GPU.
- Which CAD tools come first?
- Do materials need strength simulation?
