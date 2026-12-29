"""Writes the MINI+ settings for Klipper: PrusaSlicer's presets, flattened, with our own start and end."""
import sys

# What Klipper understands, in place of the start and end written for Prusa's firmware.
OWN = {
    "gcode_flavor": "klipper",
    "binary_gcode": "0",
    # Klipper needs [gcode_arcs] for G2 and G3.
    "arc_fitting": "disabled",
    "machine_limits_usage": "time_estimate_only",
    "start_gcode": r"G90\nM83\nM140 S[first_layer_bed_temperature]\nM104 S170\nG28\nM190 S[first_layer_bed_temperature]\nM109 S[first_layer_temperature]\nG1 Z0.2 F600\nG1 X10 Y-2 F9000\nG1 X80 E8 F1000\nG92 E0",
    "end_gcode": r"M104 S0\nM140 S0\nM107\nG91\nG1 E-2 F2400\nG1 Z10 F600\nG90\nG1 X90 Y175 F6000\nM84",
    "start_filament_gcode": '""',
    "end_filament_gcode": '""',
}
PRESETS = ["printer:Original Prusa MINI & MINI+", "print:0.20mm QUALITY @MINI", "filament:Generic PLA"]
# About the preset itself, not about slicing.
SKIP = ("inherits", "renamed_from", "compatible_", "default_", "printer_model", "printer_variant")


def main(source, out):
    sections, current = {}, None
    for line in open(source, encoding="utf-8"):
        line = line.rstrip("\n")
        if line.startswith("[") and line.endswith("]"):
            current = sections.setdefault(line[1:-1], {})
        elif current is not None and "=" in line and not line.startswith("#"):
            key, value = line.split("=", 1)
            current[key.strip()] = value.strip()

    def flat(kind, name):
        section, merged = sections[f"{kind}:{name}"], {}
        for parent in section.get("inherits", "").split(";"):
            if parent.strip():
                merged.update(flat(kind, parent.strip()))
        merged.update(section)
        return merged

    config = {}
    for preset in PRESETS:
        config.update(flat(*preset.split(":", 1)))
    config = {k: v for k, v in config.items() if not k.startswith(SKIP)} | OWN
    open(out, "w", encoding="utf-8").write("".join(f"{k} = {v}\n" for k, v in config.items()))


main(*sys.argv[1:])
