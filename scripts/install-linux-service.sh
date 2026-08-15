#!/bin/bash

# Ensure script is run with sudo
if [ "$EUID" -ne 0 ]; then
  echo "Please run this installer as root (using sudo)."
  exit 1
fi

NODE_PATH=$(which node)
NOX_DIR=$(pwd)
USER_NAME=$SUDO_USER

if [ -z "$USER_NAME" ]; then
  USER_NAME="nox"
fi

echo "Installing NØX systemd service..."
echo "Working directory: $NOX_DIR"
echo "Node executable:  $NODE_PATH"
echo "Service user:      $USER_NAME"

cat <<EOF > /etc/systemd/system/nox.service
[Unit]
Description=NØX Root Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$USER_NAME
WorkingDirectory=$NOX_DIR
Environment=NODE_ENV=production
Environment=PORT=3001
Environment=HOST=0.0.0.0
ExecStart=$NODE_PATH $NOX_DIR/scripts/start.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable nox
systemctl start nox

echo ""
echo "✓ NØX systemd service installed and started successfully."
echo "  Run 'sudo systemctl status nox' to view server status."
echo ""
