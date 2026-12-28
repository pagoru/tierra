# Agentic development

Tierra is designed by humans and developed by agents. People set the vision, look and decisions. Agents write the code, docs, tests and pull requests, review them, and merge them.

## Rules for agents

- Read [README.md](README.md) first. Docs are the source of truth for behavior.
- Before any task or pull request, check the `issues` branch (`open/`) for an existing issue. If none exists, file one first, following its README and template. One issue, one pull request.
- Link the issue id in the pull request description.
- Name branches `<type>/<issue-id>-<slug>`, for example `feat/0014-php-array-keys`. Types: `feat`, `fix`, `docs`, `chore`. Never use tool-generated names such as `claude/...`.
- Update docs in the same pull request as the code. Follow [docs-guidelines.md](docs-guidelines.md).
- Run the checks in [development.md](development.md) before opening a pull request.
- Close the issue file when its pull request merges ([issues.md](issues.md)).
- Report the full head commit SHA whenever you open or update a pull request.
- Follow [git-hygiene.md](git-hygiene.md).
- American English. Be concise.

## Who files issues

Anyone, human or agent. People describe a problem or idea; agents develop it.

## Working in parallel

- Start a new thread or session per idea or feature. Do not pile ideas into old ones.
- Only one session at a time should use a given checkout. Use separate worktrees or clones otherwise.
- New branches start from `master`, or from the newest open PR branch when the work depends on it.
