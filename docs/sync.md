# Sync

Keeps settings, spools and projects the same on several computers, after Brisa's settings sync.

## Turn it on

1. **Settings > Sync**.
2. **Create private repository on GitHub** (`<you>/tierra-settings`, needs `gh auth login`), or type the address of an empty private one.
3. On the other computers, do the same with the same repository.

## What syncs

| What | How |
| --- | --- |
| [`settings.json`](settings.md) | Per setting |
| [`spools.json`](filament.md) | Per spool |
| `projects.json` | Name and address of each project with a GitHub repo |
| Project contents | Through each project's own repo |

Not synced: local-only projects, `settings.local.json` (values marked **Only this computer**), `sync.json` and exports.

## When

On start, when the window gets focus again (at most every 5 minutes), 10 seconds after a change, and with **Sync now**.

## Both sides changed

| What | Result |
| --- | --- |
| A setting or spool | The newer file wins. The first time, the repository wins. A note in Settings > Sync says so |
| A project branch | The one on GitHub stays. This computer's is kept as `from-<computer>` |

Two computers that add a spool each keep both.

## Shared projects

**Clone here** (Settings > Sync, or **On your other computers** on the start screen) copies a project. **×** takes it off the list everywhere; folders and repos stay. Opening the project adds it again.

## Files

In the settings folder: `sync.json` (on or off, the repository), `sync/repo/` (Tierra's clone) and `sync/base.json` (what was last agreed). Nothing is sent while a file holds something shaped like a token or private key. A file with a mistake stops the sync and is not overwritten.

## Code

`app/cad/src/sync.rs` (merge and git, tested in `app/cad/tests/sync.rs`), `Repo::fetch` and `take` in `repo.rs`, `app/client/sync/`.
