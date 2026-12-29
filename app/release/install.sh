#!/bin/sh
# Installs this downloaded Tierra for this user (Linux and macOS): the app, the `tierra` command and, on
# Linux, the menu entry.
set -eu
cd "$(dirname "$0")"

share="$HOME/.local/share/tierra"
bin="$HOME/.local/bin"
mkdir -p "$share" "$bin"

# Each in one step, because the old one may be running.
put() {
  cp "$1" "$2.new"
  chmod "$3" "$2.new"
  mv "$2.new" "$2"
}

if [ "$(uname -s)" = Darwin ]; then
  # $TIERRA_APP, else the app in /Applications (from a .dmg), else yours.
  app=${TIERRA_APP:-/Applications/Tierra.app}
  [ -n "${TIERRA_APP:-}" ] || [ -d "$app" ] || app="$HOME/Applications/Tierra.app"
  mkdir -p "$(dirname "$app")"
  rm -rf "$app.new"
  cp -R Tierra.app "$app.new"
  # Not notarized by Apple: without this macOS refuses to open a downloaded app.
  xattr -dr com.apple.quarantine "$app.new" 2>/dev/null || true
  # macOS keeps permissions for the apps that fit the "designated" rule. One of our own fits every version.
  codesign --force --sign - -r='designated => identifier "dev.pagoru.tierra"' "$app.new"
  rm -rf "$app"
  mv "$app.new" "$app"
  put tierra "$bin/tierra" 755
  put repository "$share/repository" 644
  put version "$share/version" 644
  xcrun git --version >/dev/null 2>&1 || echo "Tierra keeps projects with git. Install it first: xcode-select --install"
  echo "Installed Tierra $(cat version). Open $app, or run: $bin/tierra"
  exit 0
fi

menu="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$menu"
# Unpacked rather than mounted: a mounted AppImage goes away as the window closes, while WebKit's
# processes still run from it, and the desktop then says that Tierra crashed.
# Each install has its own folder. The one before stays, for a window that is still open.
new="app.$(date +%s).$$"
rm -rf "$share/unpack"
mkdir "$share/unpack"
package=$PWD
chmod 755 Tierra.AppImage
(cd "$share/unpack" && "$package/Tierra.AppImage" --appimage-extract >/dev/null)
mv "$share/unpack/squashfs-root" "$share/$new"
rmdir "$share/unpack"
before=$(readlink "$share/current" || true)
ln -sfn "$new" "$share/current"
for old in "$share"/app.*; do
  case "${old##*/}" in "$new" | "$before") ;; *) rm -rf "$old" ;; esac
done
rm -f "$share/Tierra.AppImage"
put tierra "$bin/tierra" 755
put tierra.png "$share/tierra.png" 644
put repository "$share/repository" 644
cat >"$menu/tierra.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Tierra
Comment=CAD for 3D printing
Exec="$bin/tierra"
Icon=$share/tierra.png
Terminal=false
Categories=Graphics;Engineering;
StartupWMClass=tierra
ENTRY
update-desktop-database "$menu" 2>/dev/null || true
# Last: it says that all the rest is there.
put version "$share/version" 644

command -v git >/dev/null 2>&1 || echo "Tierra keeps projects with git, which is missing. Install it first."
echo "Installed Tierra $(cat version). Open it from the applications menu, or run: $bin/tierra"
