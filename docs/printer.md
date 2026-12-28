# Printer

Prusa MINI+ on Wi-Fi. Development machine runs Linux. Researched 2026-12-28. Nothing has been flashed or changed.

## Plan

Keep the stock Prusa firmware. Optimize from Tierra (slicer profiles, per-print tuning) and send prints through PrusaLink. Put the printer behind one interface in the app, so Moonraker (Klipper) can be added later.

Input shaper and pressure advance are built into stock firmware. The machine is a moving-bed printer with a Bowden extruder, so we expect mechanics and hotend flow to limit speed more than firmware (not measured).

## Options

| Option | Gain | Cost and risk |
| --- | --- | --- |
| Stock + host tuning (chosen) | Screen and Wi-Fi keep working | No firmware changes |
| Fork [Prusa-Firmware-Buddy](https://github.com/prusa3d/Prusa-Firmware-Buddy) (GPL-3) | Own features on a working base | Break the appendix, merge updates |
| [Klipper](https://github.com/Klipper3d/klipper/blob/master/config/generic-prusa-buddy.cfg) | Deep tuning, easy config | Break the appendix, no screen, needs a Linux host |
| From scratch | Full control | Months of work; heater safety bugs can cause fire |

## Before any custom firmware

- [Breaking the appendix](https://help.prusa3d.com/article/flashing-custom-firmware-mini-mini_14) is permanent. Per Prusa, the warranty stays, but they are not liable for damage it causes. Official firmware can still be installed.
- With Klipper, keep Prusa's bootloader, so going back stays easy.
- Check the firmware version against the [changelog](https://help.prusa3d.com/changelog/mini).

See [klipper.md](klipper.md) for the Klipper setup and app integration.
