# macOS

Apple Silicon, macOS 15 or newer. Built and updated as in [Brisa](https://github.com/verano-studio/brisa).

## Install

Either:

- Open `tierra-macos.dmg` and drag Tierra to Applications. macOS blocks it the first time, as it is not notarized: allow it in **System Settings > Privacy & Security > Open Anyway**.
- Or unpack `tierra-macos.tar.gz` in an empty folder and run `sh install.sh`, which needs no such step.

It needs `git` (`xcode-select --install`). OpenCascade is inside the app.

| Path | Contents |
| --- | --- |
| `/Applications/Tierra.app`, else `~/Applications/Tierra.app` | The app |
| `~/.local/bin/tierra` | The command |
| `~/.local/share/tierra/` | The installed version and the repository |

Projects are in `~/Tierra`, and settings in `~/.config/tierra`, as on Linux.

## Updates

As the app opens, it runs `tierra --auto-update`, which replaces the app for the next start; the window then offers to restart. They need [`gh`](https://cli.github.com), signed in (`brew install gh && gh auth login`). Channels and settings are the same as on Linux: see [releases.md](releases.md).

## Signing

There is no Apple developer certificate. The app is signed ad hoc with a designated requirement of its own, `identifier "dev.pagoru.tierra"`, so that macOS keeps granted permissions across updates. Never change it.

## Build here

`npm run install-app`, with `brew install opencascade` and the Xcode command line tools. `app/release/mac-libs.py` copies Homebrew's libraries into the app. The app then needs at least the macOS those were built for.

## Differences from Linux

- The window buttons are macOS's own, at the left. Shortcuts use ⌘.
- The window test does not run: macOS has no WebKit driver.
- The slicer is not shipped yet, as on Linux ([slicing.md](slicing.md)).
