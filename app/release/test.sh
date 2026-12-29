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
HOME="$home" XDG_DATA_HOME= XDG_CONFIG_HOME= TIERRA_APP= sh "$home/unpacked/install.sh"

if [ "$(uname -s)" = Darwin ]; then
  # The window test needs WebKit's driver, which macOS does not have. So: the package is whole and it opens.
  installed="/Applications/Tierra.app"
  [ -d "$installed" ] || installed="$home/Applications/Tierra.app"
  test -x "$home/.local/bin/tierra"
  codesign --verify --strict --deep "$installed"
  codesign -d -r- "$installed" 2>/dev/null | grep -Fx 'designated => identifier "dev.pagoru.tierra"'
  ls "$installed/Contents/Frameworks" | grep -q '^libTKernel' || { echo "OpenCascade is not in the app"; exit 1; }
  HOME="$home" DYLD_PRINT_LIBRARIES=1 "$installed/Contents/MacOS/tierra" >"$home/run.log" 2>&1 &
  pid=$!
  sleep 20
  kill -0 "$pid" || { cat "$home/run.log"; echo "Tierra did not stay open"; exit 1; }
  # A picture of the window, to look at. Not all machines allow one.
  [ -z "${TIERRA_SHOT:-}" ] || screencapture -x "$TIERRA_SHOT" || true
  kill "$pid"
  if grep -E '/opt/homebrew|/usr/local/(opt|Cellar)' "$home/run.log"; then
    echo "Tierra loaded a library from Homebrew"
    exit 1
  fi
  echo "ok: installed, signed, self-contained, and it opens"
  exit 0
fi

test -s "$home/.local/share/applications/tierra.desktop"
grep -q '^v' "$home/.local/share/tierra/version" || echo "Not a release: $(cat "$home/.local/share/tierra/version")"
# A machine without the libraries has nothing to fall back on, so all of OpenCascade must be inside.
app="$home/.local/share/tierra/current"
ls "$app/usr/lib" | grep -q '^libTKernel' || { echo "OpenCascade is not in the package"; exit 1; }
HOME="$home" APPDIR=$(readlink -f "$app") xvfb-run -a -s "-screen 0 1400x900x24" dbus-run-session \
  node app/e2e/run.mjs "$(readlink -f "$app")/AppRun"
