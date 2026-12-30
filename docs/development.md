# Development

Needs Node 22, Rust from [rustup](https://rustup.rs) (it gets the version in `rust-toolchain.toml`), git, a C++17 compiler, and WebKitGTK 4.1 and OpenCascade 7.6 or newer with their headers (the core is tested with 7.6.3, 7.9.3 and 8.0.2).

| System | Command |
| --- | --- |
| Debian, Ubuntu | `sudo apt install $(sed 's/#.*//' app/apt.txt)` |
| Fedora (untested) | `sudo dnf install gcc-c++ webkit2gtk4.1-devel librsvg2-devel opencascade-devel` |
| macOS | `brew install opencascade`, and `export OCCT_ROOT=$(brew --prefix opencascade)` |
| Arch (untested) | `sudo pacman -S --needed base-devel webkit2gtk-4.1 librsvg opencascade` |

OpenCascade in another place: set `OCCT_ROOT` to the folder that has `include/opencascade` and `lib`.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci` | Gets the client's packages |
| `npm run app` | Runs the app and reloads it on changes |
| `npm run install-app` | Builds and installs it for this user |
| `npm test` | Tests the CAD core, without a window |
| `npm run test:window` | Uses the built app like a person would |

A Tierra built here does not update itself: see [releases.md](releases.md).

`TIERRA_HOME` sets the projects folder. It is `~/Tierra` otherwise. `TIERRA_SETTINGS` sets the [settings](settings.md) folder. Use other ones while developing.

## Checks (before every PR)

CI (`.github/workflows/check.yml`) runs the same ones:

- `find docs -name '*.md' -size +4k` prints nothing.
- `cargo fmt --all --check` and `cargo clippy --all-targets -- -D warnings`, in `app/`.
- `npm test`
- `npx tauri build --debug --no-bundle`, then `npm run test:window`. It needs `xvfb`, `dbus-x11`, `xclip` and `webkit2gtk-driver`. To keep pictures: `node app/e2e/run.mjs app/target/debug/tierra <folder>`.

## Code layout

| Path | Contents |
| --- | --- |
| `app/cad/` | The CAD core, without a window: see [architecture.md](architecture.md) |
| `app/core/` | The Tauri window. Only passes calls to the core |
| `app/client/` | React. Draws what the core sends |
| `app/slicer/` | [Slicing](slicing.md): libslic3r behind a small program |
| `app/e2e/` | The window test |
| `app/release/` | Packs, installs and updates the app |
| `docs/` | Docs |

Keep this table current as the code grows.
