# Issues

Issues are Markdown files on the orphan branch `issues`, not GitHub Issues. The branch holds no code. Its `README.md` explains the format and `TEMPLATE.md` is the file to copy.

## Filing

1. Check out `issues` (or edit on GitHub).
2. Copy `TEMPLATE.md` to `open/<id>-<slug>.md`. `<id>` is the next number in `INDEX.md`, four digits.
3. Fill the front matter and sections. One issue per problem.
4. Add a row to `INDEX.md`, bump `Next id`, commit directly to `issues`.

## How agents work an issue

Always start here, even for work a person asked for directly.

1. Look in `open/` for an existing issue. If none, file one before or together with the PR.
2. Pick the highest priority, then lowest id, that is not `in-progress`.
3. Set `status: in-progress` and `assignee`, push. If the push fails, pull and pick again.
4. Work on `<type>/<issue-id>-<slug>` from `master`. Add tests, update docs.
5. Open a PR naming the issue id.
6. After merge, `git mv` the file to `closed/`, set `status: done` and `resolution: PR #<n>`, update `INDEX.md`.

Statuses: `open`, `in-progress`, `done`, `wontfix`, `duplicate`.
