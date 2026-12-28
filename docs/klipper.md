# Klipper (later option)

Not in use. Notes for if we switch; see [printer.md](printer.md).

## Setup

- A Raspberry Pi 3 or newer (or Zero 2 W) connects to the printer by micro-USB, runs Klipper and serves Mainsail or Fluidd over Wi-Fi.
- The printer's screen does not work under Klipper.

## Accelerometer

Optional. It measures resonance frequencies for input shaping. The MINI+ board has none; an ADXL345 can be plugged into the Pi temporarily. Without it, print a [ringing test tower](https://www.klipper3d.org/Resonance_Compensation.html), measure the ripples and enter the values by hand.

## Integration with Tierra

No Klipper changes needed. Its companion server [Moonraker](https://moonraker.readthedocs.io/en/latest/external_api/introduction/) has a network API: upload and start prints, live temperatures and progress, send G-code, run calibrations.

New printer behavior can go in a Python module in Klipper's `klippy/extras` folder, without changing its core.
