#!/bin/bash
# Mount the disk image, copy the app as a user would, start it and take a screenshot.
set -euo pipefail
mkdir -p smoke
ARCH=$(uname -m); hdiutil attach dist/*-macos-${ARCH/x86_64/x64}.dmg -mountpoint /tmp/dmg -nobrowse -quiet
APP=$(ls -d /tmp/dmg/*.app); NAME=$(basename "$APP" .app)
cp -R "$APP" /Applications/; hdiutil detach /tmp/dmg -quiet
codesign --verify --deep --strict "/Applications/$NAME.app"
open "/Applications/$NAME.app"
sleep "${1:-20}"
screencapture -x smoke/screen.png || true
pgrep -f "/Applications/$NAME.app/Contents/MacOS/$NAME" || { echo "the app is not running"; exit 1; }
