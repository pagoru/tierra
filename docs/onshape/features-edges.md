# Modify: fillet, chamfer, shell, draft

## Fillet (Shift+F) — Tierra: partial

Picks: edges or faces. Tierra picks only vertical, top, bottom or all edges, one radius.

- Tangent propagation (on by default); radius or constant width.
- Section: circular, conic (rho), curvature (magnitude).
- Asymmetric second radius; partial (start and end by percent, distance or entity).
- Variable radius at vertices or added edge points; smooth transition.
- Allow edge overflow, with kept edges; smooth corners, with exclusions.
- Full round: two side faces and the faces replaced.
- A too-big radius shows a preview of the problem.

## Face blend

Fillet between face sets, even disconnected: rolling ball or swept along a spine; hold lines, cliff edges, caps, limits, trim types, detached result. Advanced surfacing.

## Chamfer — Tierra: partial

Equal distance (Tierra), two distances, or distance and angle; flip per edge; offset or tangent measurement; tangent propagation.

## Shell — Tierra: partial

Remove any number of faces (Tierra: top or bottom only), or hollow with none; wall inward or outward.

## Draft — Tierra: no

- Neutral plane: faces, angle, tangent propagation, reapply fillets.
- Parting line: pull direction, split edges; one side, symmetric or two sided.
- Body draft: drafts whole parts, faces or held edges against a parting surface; adds material only; symmetric, match at parting, concave repair, corner type.
