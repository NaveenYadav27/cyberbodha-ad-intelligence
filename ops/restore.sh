#!/bin/sh
set -eu
: "${1:?Supply a trusted backup directory}"
: "${RESTORE_PROJECT:?Set a new Compose project name}"
case "$RESTORE_PROJECT" in restore-[a-z0-9]*) ;; *) echo "Use a fresh restore- project"; exit 1;; esac
dc(){ docker compose --project-name "$RESTORE_PROJECT" --env-file .env.stack "$@"; }
(cd "$1" && sha256sum -c SHA256SUMS)
existing=$(dc ps -aq)
test -z "$existing"
volumes=$(docker volume ls -q --filter "label=com.docker.compose.project=$RESTORE_PROJECT")
test -z "$volumes"
dc build web
dc up -d --wait db
dc exec -T db pg_restore --exit-on-error --no-owner --no-acl -U postgres -d research < "$1/research.dump"
dc exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d research -c 'DELETE FROM sessions'
dc run --rm --no-deps -T archive tar -C /store -xf - < "$1/objects.tar"
dc run --rm --no-deps migrate
dc up -d objects
for i in 1 2 3 4 5; do
  if dc run --rm --no-deps -T web node --import tsx scripts/verify.ts; then break; fi
  test "$i" -lt 5 || exit 1
  sleep 3
done
echo "Recovery verified. Start the restored project only after stopping the original."
