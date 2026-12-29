#!/usr/bin/env python3
"""Copies the libraries Tierra.app takes from Homebrew into it: mac-libs.py <Tierra.app>.
A Mac without Homebrew then has all it needs. The app must be signed again afterwards."""

import os
import shutil
import subprocess
import sys

SYSTEM = ("/usr/lib/", "/System/")


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def references(path):
    return [line.split(" (")[0].strip() for line in run("otool", "-L", path).splitlines()[1:]]


def rpaths(path):
    lines = run("otool", "-l", path).splitlines()
    return [lines[i + 2].split()[1] for i, line in enumerate(lines) if line.strip() == "cmd LC_RPATH"]


def find(reference, origin, homebrew):
    """The file a reference of the library at `origin` means."""
    here = os.path.dirname(origin)
    name = os.path.basename(reference)
    if reference.startswith("@rpath/"):
        rest = reference[len("@rpath/") :]
        places = [r.replace("@loader_path", here) for r in rpaths(origin)] + [here, f"{homebrew}/lib"]
        candidates = [os.path.join(place, rest) for place in places]
    elif reference.startswith("@loader_path/"):
        candidates = [os.path.join(here, reference[len("@loader_path/") :])]
    else:
        candidates = [reference]
    for candidate in candidates:
        if os.path.exists(candidate):
            return os.path.realpath(candidate)
    sys.exit(f"{name}, needed by {origin}, was not found")


def main():
    app = sys.argv[1]
    frameworks = os.path.join(app, "Contents/Frameworks")
    os.makedirs(frameworks, exist_ok=True)
    homebrew = run("brew", "--prefix").strip()
    names = {}  # a library's real path, to its name in the app
    executables = os.path.join(app, "Contents/MacOS")
    # (the file in the app, where it came from)
    todo = [(os.path.join(executables, f), os.path.join(executables, f)) for f in os.listdir(executables)]
    while todo:
        target, origin = todo.pop()
        own = os.path.basename(target)
        for reference in references(target):
            # A library lists itself first.
            if reference.startswith(SYSTEM) or (target != origin and os.path.basename(reference) == own):
                continue
            real = find(reference, origin, homebrew)
            if real not in names:
                names[real] = os.path.basename(reference)
                copy = os.path.join(frameworks, names[real])
                shutil.copy(real, copy)
                os.chmod(copy, 0o755)
                run("install_name_tool", "-id", f"@executable_path/../Frameworks/{names[real]}", copy)
                todo.append((copy, real))
            run("install_name_tool", "-change", reference, f"@executable_path/../Frameworks/{names[real]}", target)
    for name in names.values():
        run("codesign", "--force", "--sign", "-", os.path.join(frameworks, name))
    print(f"Added {len(names)} libraries to {app}")


if __name__ == "__main__":
    main()
