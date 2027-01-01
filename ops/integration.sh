#!/bin/sh
# Use only on a clean disposable Linux runner with Docker Compose and Node 24.
set -eu
test ! -e .env.stack
node ops/setup.mjs
dc(){ docker compose --env-file .env.stack "$@"; }
dc config --quiet
dc up -d --build --wait --wait-timeout 240
node --env-file=.env.stack ops/smoke.mjs
dc restart db redis objects worker web
dc up -d --wait --wait-timeout 240
node --env-file=.env.stack ops/smoke.mjs --verify
sh ops/backup.sh
RESTORE_PROJECT="restore-smoke-$(date +%s)" sh ops/restore.sh "$(ls -dt backups/*/ | head -1)"
dc stop
echo "Smoke checks complete. Data volumes retained."
