#!/usr/bin/env bash
# Renders ls-icon.svg to transparent PNGs (favicon and sidebar logo) with headless Chromium.
set -euo pipefail
cd "$(dirname "$0")"

for size in 64 640; do
  chromium --headless --allow-file-access-from-files --virtual-time-budget=5000 \
    --default-background-color=00000000 --hide-scrollbars \
    --window-size="$size,$size" --screenshot="$PWD/ls-icon-$size.png" \
    "file://$PWD/ls-icon.svg"
done
