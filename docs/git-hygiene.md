# Git hygiene

- Always `git fetch --prune` and pull before starting.
- Delete a local branch only when its remote branch is gone and it has no unique commits (same as or behind `origin/master`). Never delete a branch with unpushed work.
- Never delete branches with scripts that may run with empty variables. A push like `git push origin :ref` once deleted remote branches.
- Never force-push a shared branch or rewrite history on someone else's branch.
- Never push an empty commit to trigger CI.
- Never commit secrets, `.env` files or build output.
- Commit messages: short imperative subject, issue id when there is one.
