# Reference images

A picture (a photo, a scan, a hand drawing) laid on a plane or a flat face, to draw sketches and parts over. It takes no part in the model. After Onshape's Insert image, with Fusion's calibration and opacity.

## In the app

- **Image** on the tool bar, then choose a file, or drop one on the window, or paste it with Ctrl+V. PNG, JPEG, GIF, BMP, WebP or SVG, up to 20 MB.
- Click a plane or a flat face to lay it there.
- Drag it to move it, or pull a corner to resize it. The panel has its size, opacity, offset from the plane, angle, flips, **Show through parts** and **Lock in place**.
- **Calibrate size**: click two points a known distance apart and type that distance.
- **Sketch on this plane** draws over it.
- The list above the parts picks, shows, hides, renames and deletes images. Hiding is not saved.

## In the project

The file is copied to `images/`, named after what is in it, and committed with `tierra.json`, which holds where it lies (`images`, in mm). Every change is one commit. A deleted image's file stays, so that rolling back brings it back.

## Code

| Where | What it does |
| --- | --- |
| `app/cad/src/picture.rs` | The saved image and its file's name |
| `add_image`, `image` in `project.rs` | Keeps and reads the file |
| `app/client/design/References.tsx` | Handles, panel and list |
| `images` in `app/client/scene.ts` | Draws them |
