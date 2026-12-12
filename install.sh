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
CHECKSUM_URL="https://github.com/${REPO}/releases/latest/download/checksums.txt"

TMP_BIN="findoriginal.tmp.$$"
TMP_SUM="checksums.tmp.$$"
cleanup() {
  rm -f "$TMP_BIN" "$TMP_SUM"
}
trap cleanup EXIT

fetch_file() {
  local url="$1"
  local dest="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url"
  else
    echo "[ERROR] Please install curl first: pkg install curl -y"
    exit 1
  fi
}

compute_sha256() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  else
    echo ""
  fi
}

echo "========================================"
echo " FindOriginal Installer ($ARCH)"
echo "========================================"
echo "[DOWNLOADING] $DOWNLOAD_URL"

fetch_file "$DOWNLOAD_URL" "$TMP_BIN"

if fetch_file "$CHECKSUM_URL" "$TMP_SUM" 2>/dev/null; then
  EXPECTED_HASH="$(grep -E "([[:space:]]|/)${BIN_NAME}\$" "$TMP_SUM" | awk '{print $1}' | head -n1 || true)"
  ACTUAL_HASH="$(compute_sha256 "$TMP_BIN")"
  if [ -n "$EXPECTED_HASH" ] && [ -n "$ACTUAL_HASH" ]; then
    if [ "$EXPECTED_HASH" != "$ACTUAL_HASH" ]; then
      echo "[ERROR] SHA-256 checksum mismatch! Expected $EXPECTED_HASH, got $ACTUAL_HASH"
      exit 1
    fi
    echo "[VERIFIED] SHA-256 checksum OK"
  fi
fi

chmod +x "$TMP_BIN"
mv -f "$TMP_BIN" findoriginal

echo "[SUCCESS] Installed ./findoriginal"
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[TIP] Install optional FFmpeg for dead-link verification: pkg install ffmpeg -y"
fi
echo "Run with: ./findoriginal"
