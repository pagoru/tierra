# Releases

Planned: the workflows arrive with the app skeleton (issue 0001). Two channels, built by GitHub Actions.

| Channel | Trigger | Workflow | Result |
| --- | --- | --- | --- |
| canary | every push to `master` (not docs-only) | `canary.yml` | prerelease `canary`, replaced each time, with `canary-commit.txt` |
| stable | tag `v*` | `release.yml` | GitHub release with installers and generated notes |

## Make a stable release

Set the same version everywhere it is stored, merge, then:

```sh
git tag v1.1.0 origin/master && git push origin v1.1.0
```

Or run **Actions > Release > Run workflow** with a tag. Without a tag the run only builds and keeps files 7 days. Files are published together after all builds pass.

## CI

- `check.yml`: typecheck and build on every PR and push to `master`.
- Changes to `release.yml` run a build-only dry run on the PR.
- Canary uses `concurrency` with `cancel-in-progress`, so only the newest commit builds.

## Update channel (apps)

An app setting `update.channel` is `stable` or `canary`. Stable follows the highest `v*` release. Canary follows the `canary` prerelease and compares `canary-commit.txt` with `master` before downloading.

## Limits

Unsigned builds show OS warnings. Private repos have limited Actions minutes, and macOS counts ten times.
