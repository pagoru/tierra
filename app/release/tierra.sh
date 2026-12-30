#!/bin/sh
# tierra               opens Tierra, and gets a newer version in the background for next time
# tierra --no-update   opens it without looking for one
# tierra --update      gets a newer version now; on canary it builds the last commit here if GitHub has
#                      no build of it yet
# tierra --auto-update gets one unless automatic updates are off (the macOS app runs this as it opens)
# Tierra's settings have the rest: "update.channel" is "stable" (the default) or "canary", and
# "update.auto": false stops the background update.
share="$HOME/.local/share/tierra"
state="$HOME/.cache/tierra"

settings="${TIERRA_SETTINGS:-${XDG_CONFIG_HOME:-$HOME/.config}/tierra}/settings.json"
if [ "$(uname -s)" = Darwin ]; then
  package=tierra-macos.tar.gz
  # The menu bar and the Dock start programs with a short PATH, without Homebrew's `gh`.
  PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
else
  package=tierra-linux-x64.tar.gz
fi

# The value of a setting: a word or true and false, so no JSON reader is needed.
setting() {
  sed -n "s/.*\"$1\" *: *\"\{0,1\}\([a-z]*\).*/\1/p" "$settings" 2>/dev/null
}

# GitHub's own credentials for git, so that a private repository needs nothing but `gh auth login`.
repo_git() {
  git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"
}

# The last commit of master, unless only docs changed since GitHub's build "$1": those are not built.
tip() {
  last=$(gh api "repos/$repo/commits/master" -q .sha) || return 1
  if [ -n "$1" ] && [ "$1" != "$last" ] &&
    files=$(gh api "repos/$repo/compare/$1...$last" -q '.files[].filename') && [ -n "$files" ] &&
    ! printf '%s\n' "$files" | grep -qvE '^docs/|\.md$'; then
    last=$1
  fi
  echo "$last"
}

# Builds the commit "$1" in a clone of its own and installs it. No checkout of yours is touched.
build() {
  # The applications menu starts this with a short PATH. rustup's cargo goes first: a distribution's own is
  # often too old, and it ignores rust-toolchain.toml.
  PATH="$HOME/.cargo/bin:$PATH:$HOME/.local/bin:$HOME/.volta/bin"
  if ! command -v npm >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
    . "$HOME/.nvm/nvm.sh"
  fi
  command -v git >/dev/null 2>&1 || { echo "Building Tierra here needs git. Install it first."; return 1; }
  source="$state/source"
  log="$state/build.log"
  echo "Building $1 here. The log is $log"
  if ! (
    set -e
    [ -d "$source/.git" ] || repo_git clone -q "https://github.com/$repo" "$source"
    cd "$source"
    repo_git fetch -q origin "$1"
    git checkout -qf --detach "$1"
    # Older commits have no such script.
    [ ! -f app/release/deps.sh ] || . app/release/deps.sh
    npm ci
    GITHUB_REPOSITORY="$repo" sh app/release/package.sh local "$1" "$new/$package"
  ) >"$log" 2>&1; then
    tail -n 5 "$log"
    echo "The build failed. The log is $log"
    return 1
  fi
}

update() {
  have=$(cat "$share/version")
  # Built on this computer: updating would replace someone's own work.
  [ "$have" != local ] || { echo "This Tierra was built here. Build it again to update it."; return 0; }
  command -v gh >/dev/null 2>&1 || { echo "Updates need the GitHub command, gh. Install it, then run: gh auth login"; return 1; }
  repo=$(cat "$share/repository")
  # The app names the channel: it may not have saved the setting yet.
  from=download
  if [ "${TIERRA_CHANNEL:-$(setting update.channel)}" = canary ]; then
    release=canary
    built=$(gh release view canary -R "$repo" --json targetCommitish -q .targetCommitish 2>/dev/null) || built=
    latest=$(tip "$built") || return 1
    if [ "$latest" != "$built" ]; then
      if [ "${TIERRA_BUILD:-}" != 0 ]; then
        from=build
      else
        # In the background nothing is built: GitHub's build will do, unless it is older than this one.
        [ -n "$built" ] || return 0
        latest=$built
        case $(gh api "repos/$repo/compare/$have...$built" -q .status 2>/dev/null) in
          behind) latest=$have ;;
        esac
      fi
    fi
  else
    release=$(gh release view -R "$repo" --json tagName -q .tagName) || return 1
    latest=$release
  fi
  [ -n "$latest" ] || return 1
  [ "$have" != "$latest" ] || { echo "Tierra $have is the newest."; return 0; }
  new=$(mktemp -d) || return 1
  if [ $from = build ]; then
    build "$latest"
  else
    gh release download "$release" -R "$repo" -p "$package" -D "$new"
  fi &&
    tar -xzf "$new/$package" -C "$new" &&
    sh "$new/install.sh"
  done=$?
  rm -rf "$new"
  return $done
}

# One update at a time. macOS has no flock, so there it is a folder.
lock() {
  if command -v flock >/dev/null 2>&1; then
    exec 9>"$state/updating"
    flock -n 9
    return
  fi
  # A lock this old was left by an update that was killed.
  find "$state/updating.lock" -maxdepth 0 -mmin +60 -exec rmdir {} \; 2>/dev/null
  mkdir "$state/updating.lock" 2>/dev/null || return 1
  trap 'rmdir "$state/updating.lock"' EXIT
  trap 'exit 130' INT TERM
}

mkdir -p "$state"
if [ "${1:-}" = --update ]; then
  lock || { echo "Another update is running."; exit 1; }
  update
  exit
fi
if [ "${1:-}" = --auto-update ]; then
  [ "$(setting update.auto)" = false ] || TIERRA_BUILD=0 "$0" --update >"$state/update.log" 2>&1
  exit
fi
if [ "$(uname -s)" = Darwin ]; then
  # The app looks for updates itself as it opens.
  app=${TIERRA_APP:-/Applications/Tierra.app}
  [ -n "${TIERRA_APP:-}" ] || [ -d "$app" ] || app="$HOME/Applications/Tierra.app"
  exec open -n "$app"
fi
if [ "${1:-}" != --no-update ] && [ "$(setting update.auto)" != false ]; then
  # A process of its own, so that it goes on when the window closes. The lock keeps it to one.
  TIERRA_BUILD=0 "$0" --update >"$state/update.log" 2>&1 </dev/null &
fi
# The AppImage, unpacked by install.sh.
APPDIR=$(readlink -f "$share/current")
export APPDIR
exec "$APPDIR/AppRun"
