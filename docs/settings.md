# Settings

Open them with the gear, Ctrl+, or the search. Changes apply at once, and each can be reset. On Appearance, **See on app** moves the dialog to the side, without the shade, to try them on the app behind it.

## The file

`~/.config/tierra/settings.json` (`$XDG_CONFIG_HOME/tierra`, or `TIERRA_SETTINGS`). The folder is a git repo: each change is a commit. A file with a mistake is reported and never overwritten.

| Key | Values (default first) |
| --- | --- |
| `appearance.theme` | `darcula`, `dark`, `light` |
| `appearance.cornerRadius` | `8` (0 to 14) |
| `appearance.glow` | `true` |
| `appearance.accent` | `#3a9d5d` |
| `appearance.glowColor`, `viewColor` | empty (the theme's), or `#rrggbb` |
| `appearance.glowStrength` | `55` (0 to 100 %) |
| `appearance.panelOpacity`, `panelBlur` | `62` (20 to 100 %), `18` (0 to 40 px) |
| `appearance.tilt` | `true` |
| `appearance.tiltSize`, `tiltBlur` | `15` (0 to 40 %), `4` (0 to 14 px) |
| `units.length` | `mm`, `cm`, `m`, `in`, `ft` |
| `units.angle` | `degrees`, `radians` (no tool takes an angle yet) |
| `units.circles` | `diameter`, `radius` |
| `units.mass` | `g`, `oz` |
| `units.temperature` | `celsius`, `fahrenheit` |
| `printer.address` | empty, or the [printer](moonraker.md)'s host |
| `units.decimals` | `3` (`0` to `3`) |
| `parts.material` | `PLA`, or another material |
| `issues.autoFetch` | `5`, `off`, `1`, `15`, `30` (minutes) |
| `update.auto` | `true` |
| `update.channel` | `stable`, `canary` |

With [sync](sync.md) on, settings follow you to other computers. Those in `settings.local.json` count for this one only.

Add one in `app/client/settings/schema.ts`: the dialog and both searches follow.

Spools are saved next to it, in `spools.json`: see [filament.md](filament.md).

## Units

Projects always save mm and grams; units only change what is shown and typed (`app/client/units.ts`). A length takes a unit, such as `1/2 in`. In a formula that uses variables, numbers are mm. Scripts work in mm.

## Themes

Brisa's Islands Darcula, Dark and Light with a green accent, in `app/client/theme.css`. Take colors from there, never from a component.

## Window

As in Brisa: the window is transparent, and the page rounds its corners (the card radius plus the gap) and draws a 1 px border that takes the glow's color. It is square when maximized or full screen (`app/client/roundedWindow.ts`). Without a compositor the corners show black.

## Search

The magnifier or Shift twice finds projects, the open project's parts, actions and settings (`app/client/Search.tsx`). The settings dialog has a search of its own.
