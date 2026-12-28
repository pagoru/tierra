#!/bin/sh
# Installs a package into a home folder of its own, and uses the installed app: test.sh <file.tar.gz>
set -eu
package=$(realpath "$1")
cd "$(dirname "$0")/../.."
home=$(mktemp -d)
# The session's desktop services can still be writing there as they stop, so try again.
trap 'rm -rf "$home" 2>/dev/null || { sleep 3; rm -rf "$home"; }' EXIT
mkdir "$home/unpacked"
tar -xzf "$package" -C "$home/unpacked"
HOME="$home" XDG_DATA_HOME= XDG_CONFIG_HOME= sh "$home/unpacked/install.sh"
test -s "$home/.local/share/applications/tierra.desktop"
grep -q '^v' "$home/.local/share/tierra/version" || echo "Not a release: $(cat "$home/.local/share/tierra/version")"
# A machine without the libraries has nothing to fall back on, so all of OpenCascade must be inside.
(cd "$home" && APPIMAGE_EXTRACT_AND_RUN=1 .local/share/tierra/Tierra.AppImage --appimage-extract >/dev/null)
ls "$home/squashfs-root/usr/lib" | grep -q '^libTKernel' || { echo "OpenCascade is not in the package"; exit 1; }
rm -rf "$home/squashfs-root"
HOME="$home" APPIMAGE_EXTRACT_AND_RUN=1 xvfb-run -a -s "-screen 0 1400x900x24" dbus-run-session \
  node app/e2e/run.mjs "$home/.local/share/tierra/Tierra.AppImage"
