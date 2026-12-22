#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

bash scripts/check-sync.sh
npm test --prefix server
npm test --prefix worker
npm run build --prefix client

echo "All checks passed"
