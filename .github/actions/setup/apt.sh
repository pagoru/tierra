#!/bin/bash
# Installs the system libraries. Leaves its exit code in $RUNNER_TEMP/apt.done.
trap 'echo $? >"$RUNNER_TEMP/apt.done"' EXIT
set -eo pipefail
# The machine is thrown away, so dpkg need not wait for the disk, or index manuals.
echo force-unsafe-io | sudo tee /etc/dpkg/dpkg.cfg.d/unsafe-io
sudo rm -f /var/lib/man-db/auto-update
mkdir -p "$HOME/apt-cache/partial"
# Sources nothing here comes from.
sudo rm -f /etc/apt/sources.list.d/{microsoft,azure}*
# A stalled mirror connection is dropped and tried again.
printf 'Acquire::http::Timeout "20";\nAcquire::https::Timeout "20";\nAcquire::Retries "3";\n' | sudo tee /etc/apt/apt.conf.d/80retries
sudo apt-get update
# Checks need no recommended extras. What is packed for users keeps them.
extras=()
[ "$GITHUB_WORKFLOW" = Check ] && extras=(--no-install-recommends)
packages=(-o Dir::Cache::Archives="$HOME/apt-cache" -o APT::Keep-Downloaded-Packages=true "${extras[@]}"
  $(sed 's/#.*//' app/apt.txt) webkit2gtk-driver xvfb dbus-x11 xclip)
# The mirror has stalled a download for 10 minutes. Trying again keeps what has arrived.
for try in 1 2 3; do
  sudo timeout 150 apt-get install -y --download-only "${packages[@]}" && break
  [ "$try" = 3 ] && exit 1
done
sudo apt-get install -y "${packages[@]}"
# Root's own files, which the cache cannot read.
sudo rm -rf "$HOME/apt-cache/partial" "$HOME/apt-cache/lock"
