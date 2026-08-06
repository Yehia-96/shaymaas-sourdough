#!/bin/sh
set -e

# Applies pending migrations, then starts the server.
#
# This lives here rather than in a platform "pre-deploy" hook because Render's
# free tier doesn't offer one — and neither does it offer shell access, so
# there'd be no way to run migrations by hand either.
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
