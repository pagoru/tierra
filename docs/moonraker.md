# Printer in the app

The MINI+ with [Klipper](klipper.md), reached over the local network through [Moonraker](https://moonraker.readthedocs.io/en/latest/external_api/introduction/) (port 7125). Set its address on the start screen or in Settings > Printer. Not yet tried on a real printer: tests use a fake one.

## What shows where

| Place | Shows |
| --- | --- |
| Start screen | State, temperatures, progress, time left, pause, resume, stop |
| Printer page (click the card) | The same, the print in 3D, the camera |
| Project header | A ring with the percentage; pointing at it previews 3D and camera |

## How

- `app/cad/src/printer.rs` asks Moonraker; `app/client/printer/` draws.
- The 3D view reads the print's G-code from the printer. Moves up to Klipper's file position are solid. Very large files leave layers out.
- The nozzle is Klipper's `motion_report.live_position`, asked twice a second on the printer page.
- The camera is pictures from the first [webcam](https://github.com/mainsail-crew/crowsnest) in Moonraker, a few per second, not a video stream.

## Access

No password or API key is sent: add this computer to `trusted_clients` under `[authorization]` in `moonraker.conf`.

## Not built

Sending a file and starting a print (issue 0006).
