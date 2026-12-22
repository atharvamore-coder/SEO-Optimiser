#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

FILES=(
  "models/Analysis.js"
  "services/urlValidator.js"
)

for file in "${FILES[@]}"; do
  if ! diff -q "server/$file" "worker/$file" >/dev/null 2>&1; then
    echo "Error: drifted file detected: $file differs between server/ and worker/" >&2
    exit 1
  fi
done

echo "server and worker copies are in sync"
