# Tierra issues

This orphan branch holds bugs and feature requests as Markdown files, written for AI agents. Every issue must be complete enough to act on without asking questions. Code lives on `master`.

## Layout

- `TEMPLATE.md`: copy this to file an issue.
- `INDEX.md`: one row per issue and the next free id.
- `open/`: issues that are `open` or `in-progress`.
- `closed/`: issues that are `done`, `wontfix` or `duplicate`.

## Filing (anyone)

1. Copy `TEMPLATE.md` to `open/<id>-<slug>.md`. `<id>` is the next free number in `INDEX.md`, four digits, `<slug>` is kebab-case.
2. Fill every front matter field and section. Delete none; write `n/a` if empty.
3. Add a row to `INDEX.md` and bump `Next id`. Commit and push to `issues`. If rejected, pull, renumber if the id was taken, push again.

One problem per file, under 4 KB. No binaries; link to them.

## Picking up (agents)

1. Pull. Choose the `open` issue with the highest `priority` (p0 first), then the lowest id.
2. Set `status: in-progress`, `assignee` and the `INDEX.md` row. Push. If rejected, pull and choose again.
3. Work on `<type>/<id>-<slug>` from `master`, with tests and docs. Open a PR naming the id.
4. If unclear or not reproducible, add a `## Notes` entry, set `status: open`, clear `assignee`, stop.

## Closing

After the PR merges: `status: done`, `resolution: PR #<n>`, `git mv` to `closed/`, update `INDEX.md`. Use `wontfix` or `duplicate` (`resolution: duplicate of <id>`) when it applies.

## Fields

`id`, `type` (bug|feature), `status` (open|in-progress|done|wontfix|duplicate), `priority` (p0 blocker, p1 high, p2 normal, p3 low), `area` (app, geometry, cad, print, docs, other), `summary`, `assignee`, `resolution`, `created` (YYYY-MM-DD).
