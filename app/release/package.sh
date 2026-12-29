#!/bin/sh
# Builds the AppImage and packs it with its installer: package.sh <profile> <version> <file.tar.gz>
# The version is a tag, a commit or "local". Only a tag becomes the app's own version.
set -eu
cd "$(dirname "$0")/../.."
profile=$1
version=$2
out=$3

config='{}'
case "$version" in v*) config="{ \"version\": \"${version#v}\" }" ;; esac
rm -rf "app/target/$profile/bundle/appimage"
# Its strip does not know the libraries of newer systems.
export NO_STRIP=true APPIMAGE_EXTRACT_AND_RUN=1
if [ "$profile" = release ]; then
  npx tauri build --bundles appimage --config "$config" --verbose
else
  npx tauri build --bundles appimage --config "$config" --verbose -- --profile "$profile"
fi

package=$(mktemp -d)
trap 'rm -rf "$package"' EXIT
cp "app/target/$profile/bundle/appimage"/*.AppImage "$package/Tierra.AppImage"
cp app/release/install.sh "$package/"
cp app/release/tierra.sh "$package/tierra"
cp assets/logo/png/tierra-256.png "$package/tierra.png"
echo "$version" >"$package/version"
echo "${GITHUB_REPOSITORY:-pagoru/tierra}" >"$package/repository"
mkdir -p "$(dirname "$out")"
tar -czf "$out" -C "$package" .
echo "Packed $out"
