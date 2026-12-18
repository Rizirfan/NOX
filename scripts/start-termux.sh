#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

echo "NØX (Termux) starting..."

# Install deps if missing (node-windows is optional and may be skipped on Termux)
if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install --omit=optional || npm install
fi

# Build if missing
if [ ! -f "server/dist/index.js" ] || [ ! -d "client/dist" ]; then
  echo "Building NØX..."
  npm run build
fi

export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-3001}"

echo "Starting NØX on ${HOST}:${PORT}"
exec npm start
