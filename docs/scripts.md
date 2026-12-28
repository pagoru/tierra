# Scripts

TypeScript files in a project's `scripts/` folder add menus to Tierra. **Scripts > Add example scripts** makes two to start from. Edit them in the **Code** tab, which has types, completion and errors, or in any editor such as Brisa: `tierra.d.ts` and `tsconfig.json` beside them give types. Saving in Tierra (Ctrl+S) makes a commit that is no step of the Design or Assembly history. A menu reads the files again each time it opens.

## A script

The default export is one `action`, or a `menu` of them.

```ts
import { action, length } from "tierra";

export default action({
  name: "Round vertical edges",
  where: "part", // right-click of a part; "bar" is the Scripts menu
  params: { radius: length(2) },
  run({ part }, p) {
    part?.fillet({ edges: "vertical", radius: p.radius });
  },
});
```

| Call | What it does |
| --- | --- |
| `studio.box`, `cylinder`, `extrude` | Makes a part |
| `part.hole`, `fillet`, `chamfer`, `shell`, `extrude`, `cut` | Adds a feature |
| `part.move`, `set`, `remove` | Changes the part |
| `variables.get`, `set`; `value(formula)` | Variables and formulas |
| `ui.message(text)` | Shows a note |

Parameters are `length`, `count`, `text` and `choice`; a form asks for them before the run. A length is kept as typed, so `"rod + 0.2"` follows the variable.

## Rules

- A script changes the project only through the commands that the window uses, on a copy. If anything fails, nothing changes, and the error names the line.
- One run is one commit, named after the action, with the scripts in it. It goes into the Assembly history if it only moved parts, and into Design otherwise. Rolling back restores the recipe, not the scripts.
- No files, network or clock. `Math.random` always gives the same numbers. Limits: 10 s of script time, 64 MB, 500 changes.
- A script can import `tierra` and other files in `scripts/`.

## Inside

`app/cad/src/script/`: QuickJS ([rquickjs](https://docs.rs/rquickjs)) runs the code, [Oxc](https://oxc.rs) strips the types, and `tierra.js` is the module that scripts import. The editor is CodeMirror 6, with the TypeScript language service in a web worker (`app/client/code/`).

## Not built yet

Tools shared by all projects, panels and buttons on the 3D view, and feature, assembly and motion scripts.

## Tools for all projects

Scripts in `tools/` of the settings folder (`~/.config/tierra`) show in every project. Make one in the Code tab with "For all projects". Each save is a commit in that folder's repo.

## Features

`feature({ name, params, build })` is a step of a part. `build({ part, value, variables }, params)` calls `part.hole()`, `fillet()`, `chamfer()`, `shell()`, `extrude()` and `cut()`. The part keeps what was made, and it runs again when the script is saved or a variable changes. Add it with the part's Features buttons. See `bolt-circle.ts`.

## Assembly and motions

`part.copy(x, y, z)` puts more of a part in the assembly, and `part.copies` lists them, each with `move()` and `remove()`. Copies follow the part's shape and are steps of the assembly history.

`motion({ name, seconds, frame(t, context) })` returns `[part or copy, [x, y, z]]` pairs for second `t`. Play it in the Assembly tab; nothing is saved. See `lift.ts`.

## Views

`view({ name, tabs, state, show })` draws on the 3D view of Design and Assembly. `show` reads the project and `state` and returns:

- `panel({ title, corner, items })`: text, actions, `slider()` and `toggle()`
- `label({ at, text })`, `dimension({ from, to, text })`, `pin({ at, action })`. `at` is a point or a part.

`onChange` may change `state` (kept while the app is open) or the project (one commit). The Scripts menu turns a view on and off. See `sizes.ts`.

