#!/bin/sh
# Builds the app (an AppImage on Linux, Tierra.app on macOS) and packs it with its installer:
# package.sh <profile> <version> <file.tar.gz>. On macOS it also writes a .dmg beside the file.
# The version is a tag, a commit or "local". Only a tag becomes the app's own version.
set -eu
cd "$(dirname "$0")/../.."
profile=$1
version=$2
out=$3

# A build on someone's computer gets what it lacks.
[ -n "${CI:-}" ] || . app/release/deps.sh

config='{}'
case "$version" in v*) config="{ \"version\": \"${version#v}\" }" ;; esac
if [ "$(uname -s)" = Darwin ]; then
  bundle=app
  # Homebrew's, unless another one is named.
  export OCCT_ROOT="${OCCT_ROOT:-$(brew --prefix opencascade)}"
  # Homebrew's libraries need the macOS they were built for: this one's.
  needs="\"macOS\": { \"minimumSystemVersion\": \"$(sw_vers -productVersion | cut -d. -f1).0\" }"
  case "$version" in
    v*) config="{ \"version\": \"${version#v}\", \"bundle\": { $needs } }" ;;
    *) config="{ \"bundle\": { $needs } }" ;;
  esac
else
  bundle=appimage
  # Its strip does not know the libraries of newer systems.
  export NO_STRIP=true APPIMAGE_EXTRACT_AND_RUN=1
fi
rm -rf "app/target/$profile/bundle"
if [ "$profile" = release ]; then
  npx tauri build --bundles "$bundle" --config "$config"
else
  npx tauri build --bundles "$bundle" --config "$config" -- --profile "$profile"
fi

package=$(mktemp -d)
trap 'rm -rf "$package"' EXIT
mkdir -p "$(dirname "$out")"
if [ "$bundle" = app ]; then
  app="$package/Tierra.app"
  cp -R "app/target/$profile/bundle/macos/Tierra.app" "$app"
  python3 app/release/mac-libs.py "$app"
  # What the app reads to update itself, also when it came from the .dmg.
  inside="$app/Contents/Resources/package"
  mkdir -p "$inside"
  cp app/release/tierra.sh "$inside/tierra"
  chmod 755 "$inside/tierra"
  echo "$version" >"$inside/version"
  echo "${GITHUB_REPOSITORY:-verano-studio/tierra}" >"$inside/repository"
  # Signed ad hoc. The same as in install.sh: see docs/macos.md.
  codesign --force --sign - -r='designated => identifier "dev.pagoru.tierra"' "$app"
  image=$(mktemp -d)
  cp -R "$app" "$image/"
  ln -s /Applications "$image/Applications"
  hdiutil create -quiet -ov -volname Tierra -srcfolder "$image" -format UDZO "$(dirname "$out")/tierra-macos.dmg"
  rm -rf "$image"
else
  cp "app/target/$profile/bundle/appimage"/*.AppImage "$package/Tierra.AppImage"
fi
cp app/release/install.sh "$package/"
cp LICENSE "$package/"
cp app/release/tierra.sh "$package/tierra"
cp assets/logo/png/tierra-256.png "$package/tierra.png"
echo "$version" >"$package/version"
echo "${GITHUB_REPOSITORY:-verano-studio/tierra}" >"$package/repository"
tar -czf "$out" -C "$package" .
echo "Packed $out"
