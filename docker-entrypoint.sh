#!/bin/sh
set -e

# Applies any pending migrations, then starts the server.
#
# Normally there are none left: scripts/docker-build.sh applies them during the
# build, because `next build` reads the database and new code can't prerender
# against columns that don't exist yet. This check covers an image started
# against a database other than the one it was built against. Render's free
# tier offers neither a "pre-deploy" hook nor shell access, so the build and
# the boot are the only moments to run migrations at all.
#
# `migrate deploy` is a no-op when nothing is pending, which is the normal
# case: it connects, reads _prisma_migrations, and exits. It never generates
# or edits migrations, so it's safe to run on every boot.
#
# The CLI lives in its own directory with its own dependency tree — see the
# prisma-cli stage in the Dockerfile for why — and is pointed at the schema
# explicitly so it doesn't hunt for a prisma.config.ts that isn't shipped.

echo "→ applying database migrations"
node /app/prisma-cli/node_modules/prisma/build/index.js \
  migrate deploy \
  --schema /app/prisma/schema.prisma

echo "→ starting server"
exec node server.js
