#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

for cmd in node npm docker; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: '$cmd' is required but not installed or not in PATH." >&2
    exit 1
  fi
done

echo "node: $(node -v)"
echo "npm: $(npm -v)"
echo "docker: $(docker --version)"

copy_env_if_missing() {
  local src="$1"
  local dest="$2"
  if [[ -f "$dest" ]]; then
    echo "Skipped $dest (already exists)"
  else
    cp "$src" "$dest"
    echo "Created $dest from $src"
  fi
}

copy_env_if_missing ".env.example" ".env"
copy_env_if_missing "server/.env.example" "server/.env"
copy_env_if_missing "client/.env.example" "client/.env"

echo "Installing server dependencies..."
npm ci --prefix server

echo "Installing client dependencies..."
npm ci --prefix client

echo ""
echo "Setup complete. Next steps:"
echo "1. Fill in JWT_SECRET and MONGODB_URI in your .env files."
echo "2. Run: docker compose up --build"
