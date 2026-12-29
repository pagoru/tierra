# Feature tools

Made for printing: fewer options than Onshape ([spec](onshape/README.md)). All sizes take formulas. The code is `app/cad/src/finish.rs`.

| Tool | What it does |
| --- | --- |
| Hole | At points (or circle centers) of a sketch, square to its plane, into the part. Drilled, clearance, tapped (modeled thread) or heat-set insert, M2 to M8; simple, counterbore or countersink; blind, through or up to next |
| External thread | A modeled ISO-like thread on a round shaft, from its free end, with chamfer and undercut |
| Face blend | A round blend where two sets of faces meet |
| Shell | Opens faces, or hollows with no opening; wall inward or outward |
| Draft | Tilts faces from a neutral face |
| Move face | Offsets faces, or moves a boss or hole (pick all its faces) |
| Delete face | Removes a fillet, boss or hole; the neighbors close the gap |
| Replace face | Puts flat faces on the plane of a parallel one, plus an offset |
| Modify fillet | Gives a fillet another radius |

- **Print allowance** widens holes and narrows threads by that much on the diameter. It starts at 0.2 mm. Inserts have none.
- A project that uses one of these is format 6, which older versions refuse.
- A modeled thread takes about a second to build.
- Not built: face blend hold lines and sections, inch sizes, parting line and body draft, rotate in Move face, cosmetic threads.
- Scripts make only the simple `hole`, `fillet`, `chamfer` and `shell`.
