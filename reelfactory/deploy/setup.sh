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
  echo "API keys: press Enter to skip any of them. You can paste them later in the app: Settings -> Keys & voices."
  read -rp "Anthropic API key (the AI writer): " AKEY
  read -rp "ElevenLabs API key (natural voices, your own voice): " EKEY
  read -rp "Pexels API key (free stock footage): " PKEY
  PKEY=${PKEY:-}; XKEY=""; ZKEY=""; ZREG=""
  umask 077
  cat > .env <<ENV
DOMAIN=$DOMAIN
ADMIN_TOKEN=$PASS
ANTHROPIC_API_KEY=$AKEY
ELEVENLABS_API_KEY=$EKEY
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
echo "Then: Settings -> Keys & voices (paste any keys you skipped), and add family members under Account."
