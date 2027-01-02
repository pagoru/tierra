# The Scripting tab

Edits the [scripts](scripts.md) of the project and the tools for all projects.

- Types on hover, parameter hints, errors with quick fixes.
- Completion with docs beside the list; a name of the script API adds its import.
- F12 or Ctrl+click: definition. Alt+F7: usages. F2: rename in this file.
- Ctrl+Alt+L or Shift+Alt+F: format. Ctrl+F: find. Ctrl+S: save, which is a commit.
- Left: the outline, and a new script of each kind. Right: calls of the API to insert.

## Brisa's editor files

The colors, completion dialog, type cards and parameter hints come from [Brisa](https://github.com/verano-studio/brisa) (MIT up to the commit in `brisa.json`, AGPL-3.0 since 2026-12-30), in `app/client/brisa/`. `brisa.json` lists them and the commit they are from.

```sh
npm run sync-brisa                # from GitHub
npm run sync-brisa -- ../brisa    # from a local folder
```

- The files stay as in Brisa, but for a `@ts-nocheck` line. A file that was edited here is merged three ways; a conflict is left in the file.
- `registry.ts`, `registryStatus.ts`, `http/` and `php/` are Tierra's stand-ins for what those files import. If Brisa adds an import, the build fails until a stand-in is there, or the file is added to `brisa.json`.
- `code/vars.css` gives the CSS variables that the files expect.

## Code

`app/client/Scripting.tsx` is the tab. `app/client/code/` has the editor setup and the TypeScript language service, which runs in a web worker.
