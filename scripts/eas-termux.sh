#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SHIM="$ROOT/scripts/termux-cpus-shim.cjs"

[ -f "$SHIM" ] || {
  echo "ERROR: CPU compatibility shim missing"
  exit 1
}

export NODE_OPTIONS="--require=$SHIM${NODE_OPTIONS:+ $NODE_OPTIONS}"

cd "$ROOT"
exec npx --no-install eas-cli "$@"
