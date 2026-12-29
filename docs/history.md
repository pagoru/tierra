# History

Each tab has a bar with its own history. The whole git line, with every branch, is the version tree.

| Tab | What its history holds |
| --- | --- |
| Design | Parts, features, variables, names |
| Assembly | Where the parts stand |
| Print | The files in `exports/`. Print jobs come with PrusaLink (issue 0006) |

## Rollback and forward

Only Design and Assembly have them. `app/cad/src/steps.rs` reads everything from the commits, so it also works after a restart and on every branch.

- A change has a `Tierra-Area: design` or `assembly` line in its commit message. `Command::area` decides which.
- A roll adds one commit and never takes one away. Its message has a line such as `Tierra-Roll: design -2`: two steps back in Design.
- Rolling one area leaves the other as it is. A part that comes back stands where the assembly last had it.
- A move of a part that is gone has no effect, so the buttons pass over it.
- A new change clears the way forward in its own area only.
- Keys: Ctrl+Z, and Ctrl+Shift+Z or Ctrl+Y. Not while typing or sketching.

Commits from Tierra 0.1 have no area: moves count as Assembly, the rest as Design. Its undo (`Tierra-Restores`) went back in both.

## Version tree

The button in the bar, or the branch menu. It is a panel beside the 3D view, or the whole window.

- A mark in the Design and Assembly bars shows where other work starts. It opens the tree there.
- Picking a change previews it, read only. Nothing changes.
- **Open** goes to it. **Branch from here** starts a branch at it.
- **Compare** shows what differs from what is open. Dashed red edges are only in what is open.
- **Restore** brings its recipe back as a new change on the open branch. Scripts are not restored.
- Unlike Onshape, every change is listed, not only versions, and there is no merge.

## Versions

A version is a git tag on the open commit, so it holds the whole project and never changes. A tag made with `git tag` shows up too. A branch from it is named `from-<version>`.
