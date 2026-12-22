#!/usr/bin/env bash
# Saves all ReelDesk data (clients, footage, recordings, videos, accounts) to backup-DATE.tgz in this folder.
set -euo pipefail
cd "$(dirname "$0")/.."
docker run --rm -v reeldesk_reeldata:/data:ro -v "$PWD":/backup alpine tar czf "/backup/backup-$(date +%F).tgz" -C /data .
echo "Saved backup-$(date +%F).tgz. Copy it to your laptop: scp root@SERVER:$(pwd)/backup-$(date +%F).tgz ."
