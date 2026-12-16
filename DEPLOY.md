# Deploying to Render

**Render** (web service) + **Neon** (database) + optionally your own domain.

Chosen because it gives you HTTPS on a free `*.onrender.com` subdomain, so
nothing is blocked on buying a domain, and because a Render web service is one
long-lived container — which is what the login and order rate limiters assume
(they hold counters in process memory; see `src/lib/rate-limit.ts`).

---

## Before you start

| | |
|---|---|
| GitHub account | Render deploys from a repo. Make it **private** — it holds the client's photography |
| Render account | Sign up with GitHub at [render.com](https://render.com) — no card needed for the free plan |
| Neon connection string | You already have it, in your local `.env` |

---

## 1. Push the repo

The repository is initialised and committed locally. Create an **empty private
repo** on GitHub — no README, no `.gitignore`, nothing — then:

```bash
git remote add origin https://github.com/<you>/shaymaas-sourdough.git
git push -u origin main
```

`.env` is gitignored, so your database password stays out of the repo. Check
that for yourself before pushing:

```bash
git ls-files | grep -c "^\.env$"
```

That must print `0`.

---

## 2. Create the service on Render

Dashboard → **New → Blueprint**, pick the repo. Render reads `render.yaml` and
proposes one web service. Accept it.

It will then ask for the three values marked `sync: false`:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Your Neon pooled connection string, ending `?sslmode=require` |
| `NEXT_PUBLIC_SITE_URL` | `https://shaymaas-sourdough.onrender.com` — adjust to the name Render assigns |
| `NOTIFY_WEBHOOK_URL` | Leave blank. Unset means new orders are logged to the service log. Alerts on the baker's phone need nothing here: they're turned on from the dashboard (step 5) |

> **Set `DATABASE_URL` before the first deploy.** The build prerenders the
> homepage, the product pages and `/api/products`, so it reads the catalogue
> and will fail without it. That failure is deliberate — the alternative is a
> silently empty shop.
>
> If the build still reports `DATABASE_URL is required at build time`, Render
> isn't passing env vars into the Docker build on your plan. Fix: add it as a
> **Secret File** named `.env` containing the single `DATABASE_URL=…` line,
> which Render places in the build root.

`NEXT_PUBLIC_SITE_URL` is compiled into the client bundle, so it only takes
effect on a rebuild — if you change it later, trigger a manual deploy.

---

## 3. First deploy

Render builds and starts it. Watch the log; the first build takes several
minutes.

Migrations run during the build, from `scripts/docker-build.sh`, just before
`next build`. They have to: the build reads the database to prerender pages,
and new code can't prerender against columns that don't exist yet. You'll see
`Applying migration …` in the build log when one is pending. Render's free
plan supports neither a pre-deploy command nor shell access, so the build is
the moment to run them. The server itself never migrates, so it starts without
waiting on the database.

Migrations, and every other Prisma command, connect to Neon directly rather
than through the pooler `DATABASE_URL` names: `prisma.config.ts` drops
`-pooler` from the hostname for them. Over the pooler, the lock `migrate
deploy` takes can outlive the run and block the next one (`P1002`). The site
itself keeps using the pooled address.

---

## 4. Seed the catalogue and create the admin

**The free plan has no shell**, so run these from your own machine. They talk
to Neon directly — Render isn't involved.

Point your local `.env` at the same `DATABASE_URL` you gave Render, then:

```bash
npm run db:seed
```

Safe to re-run. It only adds starting loaves that are missing and leaves
existing ones alone, so running it again later, for the admin account below,
can't undo prices, copy or photos the baker has changed at `/admin/products`.
It prints the database host it's writing to — check that line before going
further.

Then the admin account, with a **real** password. `SEED_ADMIN_EXPLICIT=yes` is
required: without it the seed refuses to create a login, so credentials
inherited from a `.env` loaded for some other purpose can't quietly appear on
the wrong database.

```bash
SEED_ADMIN_EMAIL='shaymaa@her-real-domain.com' \
SEED_ADMIN_PASSWORD='<a long random password>' \
SEED_ADMIN_EXPLICIT=yes \
npm run db:seed
```

> ### If you developed against this same database
>
> Then it already contains things that must not go live:
>
> - the **`shaymaa@example.com` admin account with a known development
>   password** — anyone reading this repo's history can find it;
> - **demo orders and custom requests** carrying invented customer names and
>   phone numbers.
>
> The seed **upserts by email** and will not overwrite an existing password, so
> creating the real account does not remove the development one. Delete it
> explicitly:
>
> ```bash
> npx prisma studio      # open the AdminUser table, delete the dev row
> ```
>
> And clear the demo data:
>
> ```bash
> CONFIRM_CLEAR=yes npm run db:clear-requests
> ```
>
> Cleanest of all: create a **separate Neon project for production** and give
> Render that connection string, leaving your development database untouched.
> Free tier allows more than one project.

---

## 5. Check it

```bash
curl -sI https://<your-service>.onrender.com | head -3        # 200 over HTTPS
curl -s  https://<your-service>.onrender.com/robots.txt       # sitemap points at your URL
curl -sI https://<your-service>.onrender.com/admin | head -3  # 307 → /admin/login
```

Then sign in at `/admin/login`, go to `/admin/settings`, and fill in the
**wallet number**, **InstaPay address** and, if you have one, the **InstaPay
payment link** (made in the InstaPay app). Until you do, the WhatsApp
confirmation message can't tell customers where to send money — the dashboard
shows a warning saying so. On the same page, check the **WhatsApp number** and
the **social media** links that appear in the footer. The wording of each
WhatsApp message is under **WhatsApp messages** on that page.

Then turn on **new-order alerts** on each phone or computer that should get
them. Open `/admin` on it, sign in, tap **Turn on alerts for this device**,
allow notifications, then tap **Send a test alert**. On an iPhone or iPad,
first open the site in Safari, tap Share → **Add to Home Screen**, and open it
from the new icon: Apple only allows alerts for sites added that way (iOS 16.4
or later). Every device with alerts on is listed on the dashboard, where any of
them can be removed.

Prices, photos and descriptions are at `/admin/products`. Photos uploaded there
are stored in the database, so they survive redeploys. Add a photo to one loaf
now to check uploads work through Render's proxy (it should appear within a few
seconds), then delete it if you don't want it.

Run the API suite against the live site once, from your machine:

```bash
BASE_URL=https://<your-service>.onrender.com npm run test:api
```

It writes real orders. Clear them afterwards — again locally, pointed at the
same database:

```bash
CONFIRM_CLEAR=yes npm run db:clear-requests
```

---

## 6. Before real customers

**Move to the Starter plan (~$7/month).** The free plan spins down after 15
minutes idle and takes ~50 seconds to wake. Someone arriving from an Instagram
link will not wait 50 seconds.

It also has a tenth of a CPU, against Starter's half. The site is set up to
live within that: photos are converted to WebP (AVIF took over three times the
CPU), converted copies are kept for a day, and photo work uses one thread. On
the free plan, a burst of work, such as several photo uploads in a row, still
makes every page slow for a while.

If you want to stay free a while longer, point a free uptime monitor at
`/robots.txt` every 10 minutes. That route is static, so it keeps Render warm
without waking Neon — which matters, because Neon's free tier bills compute by
the hour. Free instance hours are roughly 744/month, so continuous uptime fits,
but with nothing spare.

**Attach a real domain** (Render → Settings → Custom Domains). Add the CNAME it
gives you, then update `NEXT_PUBLIC_SITE_URL` and redeploy so the sitemap,
`robots.txt` and Open Graph tags use it.

---

## Updating

Push to `main`. Render rebuilds and redeploys automatically.

Schema changes: run `npx prisma migrate dev --name describe_the_change`
locally to generate the migration file and commit it; the next build applies
it. **Never `db push` against production** — it keeps no record of what it did
and cannot be rolled back.

Because the build migrates the live database before the new version is up, the
old version runs on the new schema for a few minutes — and for good, if the
build then fails. So every migration has to work with the code before it: new
tables and new columns with defaults are fine; drop or rename something only in
a later release, once no running code reads it.

If a migration fails, the build stops there and the old version keeps running.
Prisma records the failure, and every later build stops at it (error `P3009`)
until it's cleared. Read the error in the build log, fix the cause, and check
the database for anything the migration did apply, undoing it if so. Then, from
your own machine with `DATABASE_URL` set to the production connection string,
run `npx prisma migrate resolve --rolled-back <migration_name>` and push again.

The release that added product editing brings one such migration
(`20261211120000_admin_catalogue_and_socials`: a table for uploaded photos and
two new social-link columns). It only adds things, and the build applies it;
there's nothing to run by hand.

The release that added editable messages, alerts and the money page brings
another (`20261216120000_admin_messages_and_alerts`: two settings columns, for
the InstaPay payment link and the message wording, both with defaults, plus
tables for the devices that get alerts and the site's alert keys). It also only
adds things.

---

## Things that will bite you

**Don't scale past one instance.** The rate limiters are per-process, so two
instances mean double every limit, including admin login brute-force
protection. If you ever need to scale, replace `src/lib/rate-limit.ts` with
Redis first — the module is deliberately small. The dashboard's live updates
are also kept in process memory (`src/lib/pulse.ts`), so a second instance
would miss orders that arrive at the first, and so would the cap on alerts.

**A build can fail in `next/font` for no fault of yours.** The build downloads
the site's fonts from Google Fonts. If Google sends a bad answer, the build
stops in `next/font` with `Cannot read properties of null (reading '1')`. The
running site is untouched; deploy again (Manual Deploy → Deploy latest commit).

**Don't health-check a database route.** `render.yaml` points at
`/robots.txt` on purpose. Pointing uptime monitoring at `/order` or
`/api/settings/public` every minute will exhaust Neon's compute allowance.

**Keep `.env` in `.dockerignore`.** Next copies a `.env` found at build time
into the standalone output. It's excluded, so the connection string never
lands in an image layer. Removing that line would bake your database password
into the image.

**Back up the database.** Neon's free tier has limited history. Orders, and
photos uploaded in the admin, are the things here that can't be regenerated —
set a reminder to `pg_dump` periodically.

**Keep an eye on database size.** Uploaded photos live in Postgres (Render's
disk doesn't survive a deploy). Each is re-encoded to roughly 100–300 KB, so
Neon's 0.5 GB free tier holds thousands, but it's worth a glance at Neon's
usage page now and then.

---

## If you'd rather self-host later

The same Dockerfile runs on any VM. `docker-compose.yml` and `Caddyfile` are
still in the repo for that: Caddy handles TLS, and the build takes
`DATABASE_URL` as a BuildKit secret instead of a build argument. Build on the
target machine — Prisma and sharp ship platform-specific binaries, so an image
built on an x86 laptop won't run on an ARM box.
