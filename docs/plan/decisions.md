# Decisions

## Decided

- **Name:** Tierra.
- **Process:** the [agent-git-interface](https://github.com/pagoru/agent-git-interface) pattern.
- **Focus:** a deep CAD side from the start, with many parts and materials.
- **Printer:** MINI+ on Wi-Fi, stock firmware, PrusaLink first ([printer.md](../printer.md)).

## Proposed, waiting for approval

| Topic | Proposal | Why |
| --- | --- | --- |
| App | Rust + Tauri 2, React | Same as Brisa |
| Geometry | OpenCascade on the Rust side | True solids: fillets, booleans, STEP |
| Drawing | three.js | Draws the meshes that the geometry side sends |
| Slicing | PrusaSlicer, run as a separate program | Proven Mini profiles |
| Printing | PrusaLink over the local network | Uploads and starts a print in one request |

PrusaLink upload, from its [API spec](https://github.com/prusa3d/Prusa-Link-Web/blob/master/spec/openapi.yaml): `PUT /api/v1/files/{storage}/{path}` with digest auth and `Print-After-Upload: ?1`. Not tested on a Mini yet.

## Open

- Which operating system comes first? (Development is on Linux.)
- Which CAD tools come first?
- One studio with all parts, or one file per part?
- Do materials need strength simulation?
