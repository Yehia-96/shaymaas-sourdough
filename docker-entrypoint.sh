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
# Invoked through node directly rather than the node_modules/.bin symlink,
# which doesn't always survive being copied between build stages.

echo "→ applying database migrations"
node node_modules/prisma/build/index.js migrate deploy

echo "→ starting server"
exec node server.js
