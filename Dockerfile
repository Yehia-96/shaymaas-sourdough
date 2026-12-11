# Works on Render (which builds for you) and on a plain VM.
#
# If you build this yourself, build it on the machine that will run it.
# Prisma's query engine and sharp's image binaries are platform-specific, so an
# image built on an x86 laptop will not run on an ARM server. Render builds on
# x86 and runs on x86, so this never comes up there.
#
# Debian slim rather than Alpine: Prisma and sharp both want glibc, and the
# musl variants are a recurring source of "works locally, dies in prod".

# ---- dependencies ---------------------------------------------------------
FROM node:22-slim AS deps
WORKDIR /app

# openssl is a Prisma runtime requirement, not just a build one.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
# npm 11 blocks install scripts by default; package.json's allowScripts list
# permits the ones Prisma, sharp and esbuild genuinely need.
RUN npm ci

# ---- build ----------------------------------------------------------------
FROM node:22-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Baked into the client bundle at build time, so it has to be present now
# rather than at run time.
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

ENV NEXT_TELEMETRY_DISABLED=1

# `next build` prerenders the homepage, the product pages and /api/products,
# so it genuinely needs to reach the database — a build with no DATABASE_URL
# will fail, and that is the intended behaviour rather than a silently empty
# catalogue. For the same reason it applies pending migrations first; see
# scripts/docker-build.sh.
#
# Two ways to supply it, because platforms differ:
#   - a BuildKit secret (self-hosting: `docker compose build`)
#   - a build argument (Render, and anything else that passes env vars in)
# The secret wins when both are present. Neither reaches the final image: this
# is a discarded build stage, and the `runner` stage below starts clean.
ARG DATABASE_URL=""

# Kept in a script on purpose. Docker expands build arguments into the RUN
# instruction text and BuildKit prints that to the build log, so referencing
# $DATABASE_URL inline publishes the password to anyone who can read the log.
RUN --mount=type=secret,id=database_url sh scripts/docker-build.sh

# ---- prisma CLI -----------------------------------------------------------
# A self-contained install of just the CLI, for applying migrations at startup.
#
# Copying node_modules/prisma out of the app's install doesn't work: the CLI
# pulls in transitive dependencies (@prisma/config needs `effect`, among
# others) that aren't under node_modules/prisma, so it dies at runtime with
# MODULE_NOT_FOUND. Installing it standalone gets the whole tree, and keeping
# it in its own directory means it can't collide with the traced node_modules
# that `standalone` puts at /app.
FROM node:22-slim AS prisma-cli
WORKDIR /cli

# Keep in step with the `prisma` devDependency in package.json — a mismatch
# between CLI and client versions is a support headache.
ARG PRISMA_VERSION=6.19.3
RUN npm init -y > /dev/null 2>&1 \
    && npm install --omit=dev --no-audit --no-fund "prisma@${PRISMA_VERSION}"

# ---- runtime --------------------------------------------------------------
FROM node:22-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Don't run as root.
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs

# `standalone` carries its own minimal server and node_modules; static assets
# and /public are not included and have to be copied alongside it.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Schema and migration history, for `migrate deploy` at startup.
#
# prisma.config.ts is deliberately not copied: it's TypeScript and would need
# tsx, which isn't in the production install. The CLI is pointed at the schema
# explicitly instead, so it never goes looking for a config file.
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

# The generated client and its query engine, for the app itself. Next's tracing
# usually picks these up, but the engine binaries are easy for it to miss.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma

# The CLI, self-contained and out of the way of /app/node_modules.
COPY --from=prisma-cli --chown=nextjs:nodejs /cli /app/prisma-cli

COPY --chown=nextjs:nodejs docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

USER nextjs
EXPOSE 3000

CMD ["./docker-entrypoint.sh"]
