#!/bin/sh
set -e

# Runs the production build inside the Docker builder stage.
#
# This is a script rather than an inline RUN for one reason: Docker substitutes
# build arguments into the RUN instruction *text*, and BuildKit prints that text
# to the build log. An inline `[ -z "$DATABASE_URL" ]` therefore published the
# connection string, password and all, to whoever can read the build output.
# Referenced from a script, the argument arrives as an environment variable and
# the logged command is just this filename.
#
# Two ways the connection string can arrive:
#   - a BuildKit secret at /run/secrets/database_url (self-hosting)
#   - the DATABASE_URL build argument (Render, and most platforms)
# The secret wins when both are present.

if [ -s /run/secrets/database_url ]; then
  DATABASE_URL="$(cat /run/secrets/database_url)"
fi

if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL is required at build time." >&2
  echo "       next build prerenders the homepage, the product pages and" >&2
  echo "       /api/products, so it reads the catalogue. Failing here is" >&2
  echo "       deliberate — the alternative is deploying an empty shop." >&2
  exit 1
fi

export DATABASE_URL

npx prisma generate

# The build reads the database, so its schema has to be current first: new
# code that queries a column the database doesn't have yet fails the build,
# and a migration left for container start would then never get to run.
# Applying it here means the previous version runs on the migrated database
# until the new one is up (for good, if the build then fails), so every
# migration must work with the code before it: add first, remove in a later
# release. `migrate deploy` only applies what's pending; otherwise it's a
# no-op.
npx prisma migrate deploy

npm run build
