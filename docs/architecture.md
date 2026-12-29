# Architecture

The window never builds solids. It sends a command and shows the snapshot that comes back. It does place the points of a [sketch](sketches.md).

```
app/client (React, three.js) -> app/core (Tauri) -> app/cad (Rust) -> OpenCascade, git
```

A crash inside OpenCascade (a bad address, or no stack left) is reported as an error of that step, by the guard in `occ.cpp`. Commands run on threads with 64 MiB of stack.

On close, the window kills WebKit's web process: left to exit by itself, it can crash inside the NVIDIA driver.

## The core, `app/cad`

| File | What it does |
| --- | --- |
| `occ/occ.cpp` | The only C++: a thin layer over OpenCascade. Every result is checked to be a valid solid |
| `solid.rs` | The only Rust that calls it |
| `value.rs` | Typed sizes: numbers and formulas such as `rod + 0.2`, kept as typed |
| `model.rs` | The recipe, and how it becomes solids |
| `sketch.rs` | [Sketches](sketches.md) |
| `make.rs` | [Extrude, revolve, sweep and the rest](solids.md) |
| `body.rs` | [Curves and surfaces](surfaces.md) |
| `command.rs` | Every possible change. Scripts will use the same ones |
| `repo.rs` | Runs `git` |
| `steps.rs` | Rollback and forward: see [history.md](history.md) |
| `spawn.rs` | Starts other programs without the AppImage's own libraries |
| `github.rs` | A project's repo on GitHub, through `gh`: see [projects.md](projects.md) |
| `script/` | TypeScript actions and menus: see [scripts.md](scripts.md) |
| `project.rs` | The projects folder and exports |
| `printer.rs` | The [printer](moonraker.md), through Moonraker |
| `issues.rs` | Tierra's own [issues](issues.md), filed from the app |
| `settings.rs` | The person's [settings](settings.md) |
| `update.rs` | What is installed, what is newer |

## A project

A folder in `~/Tierra` that is a git repo. `tierra.json` holds the recipe: preferred materials, variables, sketches, and parts with their features. Solids are always rebuilt from it. `scripts/` holds its scripts. `exports/` is ignored by git.

- **One change, one commit**, with a readable message. A command that fails changes nothing.
- **Rollback, forward and named versions**: see [history.md](history.md).
- **An older change** is a detached HEAD. An edit to it starts the branch `from-<hash>`, or `from-<version>`.
- **Edits from outside** are never overwritten: Tierra stops until they are committed or discarded.

## Features

- A new or edited feature has to work, or it is refused. If an earlier change breaks a later feature, that feature shows its error and the ones after it are not built.
- Fillets and chamfers take a group of edges (vertical, top, bottom, all), which stays right when earlier features change, or picked ones: each edge by a point on it, each face by its normal, offset and a point. Shells open picked faces the same way. A pick that an earlier change moved away fails and says so; stable names are not built yet. A round face is picked by a point on it. See [features.md](features.md).
- The solid after each feature is kept in memory, so a change to a late feature does not rebuild the early ones. Checks and previews use the same solids.
- Neighboring holes that do not overlap are cut in one step, which is several times faster.

## Accuracy

`app/cad/tests/solids.rs` compares parts with volumes worked out by hand, to 1 part in a billion, also after a STEP round trip. STL files are within 0.01 mm of the true shape.

Measured in a cloud container, in release mode: a part with 50 features takes under 0.2 s to build from nothing, and 0.09 s after a change to its last feature. With saving in git, a change takes 0.12 to 0.21 s.
