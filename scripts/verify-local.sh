#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/.."
OUT="$HOME/ironx-verify-local.txt"
run() {
  echo
  echo "===== $1 ====="
  shift
  "$@"
  code=$?
  echo "EXIT_CODE=$code"
  return "$code"
}
status=0
{
  echo "IRONX LOCAL VERIFICATION"
  echo "DATE=$(date -Iseconds 2>/dev/null || date)"
  if [ -f package-lock.json ]; then
    run "DEPENDENCY INSTALL" npm ci || status=1
  else
    echo "No package-lock.json was included in this source export; using npm install."
    run "DEPENDENCY INSTALL" npm install || status=1
  fi
  run "TESTS" npm test || status=1
  run "TYPECHECK" npm run typecheck || status=1
  run "EXPO DOCTOR" npx expo-doctor@1.21.9 || status=1
  echo
  echo "===== SECURITY AUDIT (INFORMATIONAL) ====="
  npm audit || echo "npm audit reported advisories; do not run npm audit fix --force on Expo SDK 55."
  echo "FINAL_STATUS=$status"
} > "$OUT" 2>&1
cat "$OUT"
if command -v termux-clipboard-set >/dev/null 2>&1; then
  termux-clipboard-set < "$OUT"
  echo "REPORT COPIED TO CLIPBOARD"
else
  echo "Clipboard utility unavailable. Report saved at $OUT"
fi
exit "$status"
