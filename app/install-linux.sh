#!/bin/sh
# Builds Tierra from this checkout, and installs it for this user.
set -eu
cd "$(dirname "$0")/.."

npm ci
npx tauri build --no-bundle -- --profile local

bin="$HOME/.local/bin"
apps="$HOME/.local/share/applications"
icons="$HOME/.local/share/icons/hicolor/256x256/apps"
mkdir -p "$bin" "$apps" "$icons"
# In one step: the old one may be running.
cp app/target/local/tierra "$bin/tierra.new"
mv "$bin/tierra.new" "$bin/tierra"
cp assets/logo/png/tierra-256.png "$icons/tierra.png"
cat >"$apps/tierra.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Tierra
Comment=CAD for 3D printing
Exec="$bin/tierra"
Icon=tierra
Categories=Graphics;Engineering;
EOF

echo "Installed. Open Tierra from the menu, or run: $bin/tierra"
