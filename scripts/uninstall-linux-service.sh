#!/bin/bash

# Ensure script is run with sudo
if [ "$EUID" -ne 0 ]; then
  echo "Please run this uninstaller as root (using sudo)."
  exit 1
fi

echo "Stopping NØX systemd service..."
systemctl stop nox
systemctl disable nox

if [ -f /etc/systemd/system/nox.service ]; then
  rm /etc/systemd/system/nox.service
  systemctl daemon-reload
fi

echo ""
echo "✓ NØX systemd service removed."
echo "  Your database and files in 'nox-data/' were kept safe."
echo ""
