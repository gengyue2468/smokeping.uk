#!/usr/bin/env bash
set -euo pipefail

# Prune old SmokePing generations while respecting the reader/syncer lock protocol:
# acquire exclusive .lock first, then exclusive .reader-readers.lock, re-read current,
# delete only non-current generations beyond KEEP, and release in reverse order.

ROOT="${1:?usage: smokeping-gc.sh <mirror-root> [keep]}"
KEEP="${2:-3}"

if ! [[ "$KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "invalid keep count: $KEEP" >&2
  exit 1
fi

LOCK="$ROOT/.lock"
READERS_LOCK="$ROOT/.reader-readers.lock"
GEN_DIR="$ROOT/generations"

[ -d "$GEN_DIR" ] || exit 0
[ -f "$LOCK" ] && [ -f "$READERS_LOCK" ] || exit 0

exec 8<>"$LOCK"
flock -x 8
exec 9<>"$READERS_LOCK"
flock -x 9

cleanup() {
  flock -u 9 || true
  flock -u 8 || true
}
trap cleanup EXIT

current_target="$(readlink "$ROOT/current" 2>/dev/null || true)"
current_name="${current_target#generations/}"

mapfile -t gens < <(
  find "$GEN_DIR" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' \
    | sort -rn \
    | awk '$2 ~ /^[0-9a-f]{32}$/ {print $2}'
)

kept=0
for name in "${gens[@]}"; do
  if [ "$name" = "$current_name" ]; then
    kept=$((kept + 1))
    continue
  fi
  if [ "$kept" -lt "$KEEP" ]; then
    kept=$((kept + 1))
    continue
  fi
  rm -rf -- "$GEN_DIR/$name"
done
