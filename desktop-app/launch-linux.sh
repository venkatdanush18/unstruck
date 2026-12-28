#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v node >/dev/null 2>&1; then
  echo "Unstruck needs Node.js 18 or newer." >&2
  exit 1
fi
exec node "$APP_ROOT/launch.mjs"
