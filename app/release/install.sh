#!/bin/sh
# Installs this downloaded Tierra for this user: the app, the `tierra` command and the menu entry.
set -eu
cd "$(dirname "$0")"

share="$HOME/.local/share/tierra"
bin="$HOME/.local/bin"
menu="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$share" "$bin" "$menu"

# Each in one step, because the old one may be running.
put() {
  cp "$1" "$2.new"
  chmod "$3" "$2.new"
  mv "$2.new" "$2"
}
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
