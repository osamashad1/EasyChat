#!/usr/bin/env bash
# ReelDesk one-step server setup. Run as root on a fresh Ubuntu 24.04 server, inside the unzipped ReelDesk folder:
#   bash deploy/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1/4 Docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh

echo "== 2/4 Extra memory (swap) for video making on small servers"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== 3/4 Settings"
if [ ! -f .env ]; then
  IP=$(curl -fsS https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
  DEF="${IP//./-}.sslip.io"
  read -rp "Web address (your domain, or press Enter for $DEF): " DOMAIN; DOMAIN=${DOMAIN:-$DEF}
  while true; do read -rsp "Owner password (10+ characters): " PASS; echo; [ ${#PASS} -ge 10 ] && break; echo "Too short."; done
  read -rp "Anthropic API key (Enter = demo mode with sample words): " AKEY
  read -rp "Pexels API key (optional, Enter to skip): " PKEY
  read -rp "Pixabay API key (optional, Enter to skip): " XKEY
  read -rp "Azure Speech key (optional, Enter to skip): " ZKEY
  ZREG=""; [ -n "$ZKEY" ] && read -rp "Azure Speech region (e.g. westeurope): " ZREG
  umask 077
  cat > .env <<ENV
DOMAIN=$DOMAIN
ADMIN_TOKEN=$PASS
ANTHROPIC_API_KEY=$AKEY
PEXELS_API_KEY=$PKEY
PIXABAY_API_KEY=$XKEY
AZURE_SPEECH_KEY=$ZKEY
AZURE_SPEECH_REGION=$ZREG
PUBLIC_URL=https://$DOMAIN
POST_TZ=Europe/Berlin
ENV
fi
DOMAIN=$(grep '^DOMAIN=' .env | cut -d= -f2)

echo "== 4/4 Build and start (first time takes 5-10 minutes)"
docker compose up -d --build
echo
echo "Done. Open https://$DOMAIN on any phone or computer and log in as: owner"
echo "Then add family members under Account."
