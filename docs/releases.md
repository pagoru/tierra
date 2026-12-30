# Releases

GitHub Actions builds Tierra for Linux x64 and [macOS](macos.md) (Apple Silicon). Two channels, like Brisa's:

| Channel | Trigger | Workflow | Result |
| --- | --- | --- | --- |
| stable | tag `v*` | `release.yml` | GitHub release with generated notes |
| canary | every push to `master` (not docs-only) | `canary.yml` | prerelease `canary`, replaced each time |

Both make `tierra-linux-x64.tar.gz` (an AppImage) and `tierra-macos.tar.gz` (`Tierra.app`), each with OpenCascade inside, `install.sh` and the `tierra` command, plus `tierra-macos.dmg`. Before publishing, `app/release/test.sh` installs each into an empty home folder; on Linux it uses the app, on macOS it opens it.

## Make a stable release

```sh
git tag v0.2.0 origin/master && git push origin v0.2.0
```

Or run **Actions > Release > Run workflow** with a tag. The tag becomes the app's version. Without a tag the run only builds, and keeps the files for 7 days. A pull request that changes the release does the same.

## Install on Linux

For macOS see [macos.md](macos.md). Unpack the file in an empty folder and run `sh install.sh`. Nothing needs root:

| Path | Contents |
| --- | --- |
| `~/.local/share/tierra/` | The app, unpacked from the AppImage, its icon and its version |
| `~/.local/bin/tierra` | The command |
| `~/.local/share/applications/tierra.desktop` | The menu entry |

The AppImage is unpacked because a mounted one goes away while WebKit's processes still run from it, which the desktop reports as a crash on close.

Projects are in `~/Tierra`, and no install or update touches them. To uninstall, delete the three above.

## Updates

`tierra` (also from the menu) opens the app at once and gets a newer version in the background, for the next start. The window then offers to restart. **Settings > Updates** shows the installed and the newest version, checks and updates now, and has the channel and automatic updates. The repository is private, so this needs [`gh`](https://cli.github.com), signed in. Without it Tierra works, but stays as it is.

- `tierra --update` updates now, and says what it did.
- `tierra --no-update` skips it once.
- The **canary** channel follows the last commit of `master`. If GitHub has no build of it yet, **Settings > Updates > Build here** (or `tierra --update`) [builds it on this computer](#build-the-last-commit-here). It and automatic updates are [settings](settings.md).
- The log is `~/.cache/tierra/update.log`.
- One built with `npm run install-app` never updates itself.

## Build the last commit here

What [development](development.md) lists and is missing gets installed first (`app/release/deps.sh`): rustup and Node in your home folder, and the system libraries after asking for your password. The source is cloned into `~/.cache/tierra/source`, so no checkout of yours is touched, and the log is `~/.cache/tierra/build.log`. Automatic updates never build: they keep to GitHub's builds. Commits that only change docs do not count.

## CI

`check.yml` runs every check on each PR and push to `master`, in three jobs: `check` (the window test), `lint` (format, typecheck, clippy) and `test` (Rust tests). All workflows share `.github/actions/setup`. It caches the system packages and the Rust build, and installs the packages while the rest of the setup runs. macOS gets OpenCascade from Homebrew, and also runs `npm test` in `release.yml`. A tag can only use caches made on `master`, so `release.yml` also builds there (without publishing) when the crates or the setup change.

## Limits

- Linux x64 with glibc 2.39 or newer: Ubuntu 24.04, Debian 13, Fedora 40, or a current Arch. Only tested on Ubuntu 24.04.
- No `.deb`: the OpenCascade packages have other names on each version of Debian and Ubuntu.
- Not signed. Private repositories have limited Actions minutes.
