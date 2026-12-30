#!/bin/sh
# Builds Tierra from this checkout, and installs it for this user.
set -eu
cd "$(dirname "$0")/.."

. app/release/deps.sh
npm ci
new=$(mktemp -d)
trap 'rm -rf "$new"' EXIT
sh app/release/package.sh local local "$new/tierra.tar.gz"
tar -xzf "$new/tierra.tar.gz" -C "$new"
sh "$new/install.sh"
