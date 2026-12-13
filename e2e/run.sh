#!/usr/bin/env bash
# The end-to-end tests of the API: the tests of e2e/routes.e2e.js run in the
# image of the API against a real PostGIS with the seed e2e/seed.sql. Each
# test requests a route, so each SQL statement of the API runs for real.
#
# The image of the database is pinned by digest. PostgreSQL 17 and PostGIS 3.5
# are the versions of production. In production, the API reads the database
# directly (no pgpool), so this is the real path.
#
# Usage: bash e2e/run.sh <image of the API>
# The CI workflow runs it with the image of the pull request. The containers
# and the network are removed at the end. The exit code is 0 when all tests
# pass.
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "usage: bash e2e/run.sh <image of the API>" >&2
  exit 2
fi
image=$1
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

db_image='postgis/postgis:17-3.5-alpine@sha256:894f570c0cf0664ed5576a8fd5d5bfb8fb1b19d592885b686c3a88c8bd90c41f'

# Unique names, so that 2 runs on one machine do not meet.
prefix="web-map-api-e2e-$$"
net="${prefix}-net"
db="${prefix}-postgis"

cleanup() {
  docker rm -f -v "${db}" > /dev/null 2>&1 || true
  docker network rm "${net}" > /dev/null 2>&1 || true
}
trap cleanup EXIT

cleanup
docker network create "${net}" > /dev/null

# The pg package of the API (version 7) cannot do the SCRAM login of
# PostgreSQL 17, so the database trusts each client. It has no published
# port: only the containers of this network reach it.
docker run -d --name "${db}" --network "${net}" -e POSTGRES_HOST_AUTH_METHOD=trust "${db_image}" > /dev/null

# The image first starts a temporary server for its init scripts, which
# listens only on the Unix socket. Ask over TCP, so that only the final
# server answers.
ready=0
for _ in $(seq 1 90); do
  if docker exec "${db}" psql -h 127.0.0.1 -U postgres -q -c 'SELECT postgis_version()' > /dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
if ((ready == 0)); then
  echo "e2e: the database did not start" >&2
  docker logs --tail 100 "${db}" >&2
  exit 1
fi
docker exec -i "${db}" psql -U postgres -q -v ON_ERROR_STOP=1 < "${here}/seed.sql"
docker exec "${db}" psql -U postgres -A -t -c 'SELECT version()' -c 'SELECT postgis_lib_version()'

# --init: a stop signal (Ctrl+C, a time limit) ends the tests. Node.js as the
# first process of a container ignores it.
docker run --rm --init --network "${net}" \
  -e "DATABASE_URL=postgresql://postgres@${db}:5432/postgres" \
  "${image}" npm run test:e2e
echo "e2e: all tests passed"
