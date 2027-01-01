#!/bin/sh
set -eu
umask 077
dc(){ docker compose --env-file .env.stack "$@"; }
dir="backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p backups
mkdir "$dir"
dc stop worker web
trap 'dc start web worker' EXIT
dc exec -T db pg_dump -U postgres -Fc research > "$dir/research.dump"
dc stop objects
trap 'dc start objects web worker' EXIT
dc run --rm --no-deps -T archive tar -C /store -cf - . > "$dir/objects.tar"
(cd "$dir" && sha256sum research.dump objects.tar > SHA256SUMS)
echo "Backup complete in $dir"
