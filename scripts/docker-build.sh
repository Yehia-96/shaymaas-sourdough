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
npm run build
