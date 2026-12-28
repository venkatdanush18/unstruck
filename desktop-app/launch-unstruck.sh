#!/bin/bash
# Finds Node.js, then hands over to the shared launcher. main.m turns the exit codes into messages:
# 10 Node.js missing, 11 Node.js too old, 12 no supported browser, 13 no free port, 14 server did not start, 15 browser did not open.
set -u

APP_ROOT="$(cd "$(dirname "$0")/app" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

NODE_BIN="$(command -v node || true)"
[ -n "$NODE_BIN" ] || exit 10
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
[ "$NODE_MAJOR" -ge 18 ] 2>/dev/null || exit 11

exec "$NODE_BIN" "$APP_ROOT/launch.mjs" --background
