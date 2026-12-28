# Pull requests

- One issue per PR. Branch: `<type>/<issue-id>-<slug>`.
- Title: short, imperative. Body: what and why, the issue id, how it was checked. Follow `.github/pull_request_template.md`.
- Docs change in the same PR as the code.
- CI (`check`) must pass. Never skip or disable a test to get green.
- Report the full head SHA when opening or updating a PR, so it can be tested.
- Merge with squash. The squashed title ends with `(#<pr>)`.
- After merge, close the issue ([issues.md](issues.md)) and delete the merged branch.
