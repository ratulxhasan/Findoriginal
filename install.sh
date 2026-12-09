#!/usr/bin/env bash
set -euo pipefail

REPO="ratulxhasan/Findoriginal"
ARCH="$(uname -m)"

case "$ARCH" in
  aarch64|arm64)
    BIN_NAME="findoriginal-android-arm64"
    ;;
  armv7l|armv8l|armhf|arm)
    BIN_NAME="findoriginal-android-arm"
    ;;
  x86_64|amd64)
    BIN_NAME="findoriginal-linux-amd64"
    ;;
  *)
    echo "[ERROR] Unsupported architecture: $ARCH"
    exit 1
    ;;
esac

DOWNLOAD_URL="https://github.com/${REPO}/releases/latest/download/${BIN_NAME}"

echo "========================================"
echo " FindOriginal Installer ($ARCH)"
echo "========================================"
echo "[DOWNLOADING] $DOWNLOAD_URL"

if command -v curl >/dev/null 2>&1; then
  curl -fsSL "$DOWNLOAD_URL" -o findoriginal
elif command -v wget >/dev/null 2>&1; then
  wget -qO findoriginal "$DOWNLOAD_URL"
else
  echo "[ERROR] Please install curl first: pkg install curl -y"
  exit 1
fi

chmod +x findoriginal
echo "[SUCCESS] Installed ./findoriginal"
echo "Run with: ./findoriginal"
