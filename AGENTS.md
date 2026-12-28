# Agents

Read [docs/agents.md](docs/agents.md) and [docs/README.md](docs/README.md) first. Short version:

1. Fetch with `--prune` and pull.
2. Find an issue on the `issues` branch (`open/`). If none, file one. One issue, one PR.
3. Branch `<type>/<issue-id>-<slug>` from `master` (`feat`, `fix`, `docs`, `chore`).
4. Update docs in the same PR. Docs files stay under 4 KB, indexes current.
5. Run the checks in [docs/development.md](docs/development.md).
6. Open the PR, link the issue, report the full head SHA.
7. After merge, close the issue file.

American English. Be concise.
