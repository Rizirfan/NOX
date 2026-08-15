#!/bin/bash
cd "$(dirname "$0")"
echo "──────────────────────────────────────────"
echo "Starting NØX in Development Mode..."
echo "──────────────────────────────────────────"
npm run dev
read -p "Press enter to exit..."
