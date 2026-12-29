# Issues

Issues are Markdown files on the orphan branch `issues`, not GitHub Issues. The branch holds no code. Its `README.md` explains the format and `TEMPLATE.md` is the file to copy.

## Filing

1. Check out `issues` (or edit on GitHub).
2. Copy `TEMPLATE.md` to `open/<id>-<slug>.md`. `<id>` is the next number in `INDEX.md`, four digits.
3. Fill the front matter and sections. One issue per problem.
4. Add a row to `INDEX.md`, bump `Next id`, commit directly to `issues`.

## From the app

The bug button in the header (or **Report a problem or an idea** in the search) lists the issues and files new ones. **Point at it** frames what is under the pointer and records the spot that you click. Hold Shift to use the app meanwhile, for example to open a menu. The version, system, tab and project are added.

- It uses Tierra's repository, with your git sign-in or `gh`'s. A private one needs access.
- **Ctrl+V** in a box adds the screenshot on the clipboard. It is saved as `images/<id>-<n>.png` on the branch.
- A new issue gets its number when it is sent. Without a connection it waits and is sent the next time the list is read.
- **Refresh** at the bottom right reads the list again, beside the time of the last fetch. While the panel is open it also fetches by itself, every `issues.autoFetch` minutes (Settings › Issues; `off` leaves only the button).
- **Edit** on an issue changes its fields and status. A closed one moves to `closed/`, a reopened one back. One that changed meanwhile is not overwritten, and nothing is saved without a connection.
- `TIERRA_ISSUES_REMOTE` names another repository, `TIERRA_ISSUES` another folder for the local copy (`~/.local/share/tierra-issues`).

## How agents work an issue

Always start here, even for work a person asked for directly.

1. Look in `open/` for an existing issue. If none, file one before or together with the PR.
2. Pick the highest priority, then lowest id, that is not `in-progress`.
3. Set `status: in-progress` and `assignee`, push. If the push fails, pull and pick again.
4. Work on `<type>/<issue-id>-<slug>` from `master`. Add tests, update docs.
5. Open a PR naming the issue id.
6. After merge, `git mv` the file to `closed/`, set `status: done` and `resolution: PR #<n>`, update `INDEX.md`.

Statuses: `open`, `in-progress`, `done`, `wontfix`, `duplicate`.
