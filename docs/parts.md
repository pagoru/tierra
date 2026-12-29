# Parts list and folders

Onshape has folders in its feature list and assemblies, not in the parts list of a Part Studio. Tierra takes the feature folder behavior to parts.

- The folder button beside **Parts**, or **Add selection to folder…** in a right-click menu, makes a folder. Folders nest.
- Ctrl+click and Shift+click pick several lines. A picked folder stands for all the parts inside it.
- Drag lines onto a folder to move them in, onto a part to put them before it, or below the list to move them out.
- A folder, or several parts, can be: given a material or color, exported (STL per part, or one STEP), zoomed to, hidden, shown alone and deleted.
- **Unpack folder** removes the folder and keeps what is in it.

## Kept in the recipe

`outline` in `tierra.json` holds the folders and the order: part ids, and folders with `id`, `name` and `items`. Parts that it leaves out come last. Older versions of Tierra open such a project, but drop the folders when they save.

## Not yet

Moving a folder as one in the Assembly tab.
