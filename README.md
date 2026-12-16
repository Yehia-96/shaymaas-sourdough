# Shaymaa's Sourdough

Bilingual (EN/AR) bakery site with an order-request backend. Customers browse
the range, build a basket and submit a request; nothing is charged online. The
baker gets an alert when a request comes in, confirms it on WhatsApp with the
message already written, and works from a bake sheet.

**Stack:** Next.js 15 (App Router) · TypeScript · PostgreSQL · Prisma · Tailwind v4
**Requires:** Node ≥ 20.9 (developed against 24 LTS)

---

## Getting started

You need a PostgreSQL database. There's no Docker requirement — the quickest
path is a free [Neon](https://neon.tech) project: create one, copy the pooled
connection string.

```bash
cp .env.example .env    # then paste your DATABASE_URL into it
npm install
npm run db:push         # create the tables
npm run db:seed         # 6 products, 12 variants, from the printed price list
npm run dev
```

The seed is safe to re-run. It only adds starting loaves that are missing and
never touches ones that exist, so re-running it (for example to create the admin
login) can't undo prices, copy or photos edited at `/admin/products`.

> If you drop and re-seed the database, run `npm run build` again before
> testing. `/` and `/api/products` are prerendered with `revalidate`, so a
> stale build can still be serving the previous run's variant ids and every
> order will come back 409.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:push` | Sync schema without a migration (use while iterating) |
| `npm run db:migrate` | Create a migration (use once the schema settles) |
| `npm run db:seed` | Add the starting loaves (if missing), settings and admin login |
| `npm run db:studio` | Browse the data |
| `npm run db:clear-requests` | Delete all orders/requests/messages and reset references (keeps catalogue) |
| `npm run test:unit` | Unit tests for the pure rules: product form, photo processing, social links, basket refresh, deleting a loaf, WhatsApp message wording and the InstaPay link, new-order alerts and the alerts service worker, live updates, sign-in checks, the money page's dates and sums, the database address Prisma's commands use, and that the admin never relies on the browser's own pop-ups (no server or database) |
| `npm run test:api` | 47 integration tests against a running server (writes rows — scratch DB only) |
| `npm run test:auth` | 101 admin-auth tests, mostly negative (none store anything); needs `ADMIN_EMAIL` + `ADMIN_PASSWORD`. With `ALLOW_WRITES=1`, against a server and scratch database on this machine, 8 more add and delete a hidden test loaf with a photo, change a message's wording and put it back, and turn alerts on and off for a made-up device |

> `test:auth` skips one check against `next dev`: the dev server embeds
> server-side data in the RSC payload that a production build never emits, so
> "does the dashboard leak phone numbers" is only meaningful against
> `npm run build && npm start`. Run it there before shipping.

**Deploying:** see [DEPLOY.md](DEPLOY.md) — Render + Neon, via Docker.
Migrations are baselined (`0_init` is recorded as applied against the current
database), so releases run `prisma migrate deploy` rather than `db push`.

---

## What's built

**Data layer — complete.** Schema, seed, and all six public API routes, with
the handoff's validation rules enforced end to end.

| Endpoint | |
|---|---|
| `GET /api/products` | Active products, both languages, variants + images |
| `GET /api/products/:slug` | One product |
| `POST /api/orders` | Order request — prices server-side, returns `{ reference, totalEgp, status }` |
| `POST /api/custom-requests` | Custom order enquiry |
| `POST /api/contact` | Contact message |
| `GET /api/settings/public` | Lead time, bake days, payment note, socials, order window |

**All 8 screens are built.** Home, price list, product page, checkout, custom
orders, FAQ, contact, and the admin dashboard behind a login.

The customer path works end to end — browse, open a loaf, pick size and
slicing, add to basket, submit an order request, get a reference. All three
public forms (order, custom request, contact) post to their endpoints with
per-field validation, honeypots and duplicate suppression.

**Admin** sits behind an email/password login at `/admin/login`. The dashboard
has the four stat cards, the All / New / Confirmed tabs, the combined queue of
orders *and* custom requests, and a bake sheet that aggregates confirmed orders
for the next bake day. Confirming an order, marking it baked, and pricing a
custom request all work. A menu at the top of every admin page leads to
Orders, Money, Products and Settings.

**New requests appear without a refresh.** While the dashboard is on screen it
checks for arrivals every 15 seconds. A new order or custom request drops into
the queue with a banner that opens it, and a chime that can be turned off.
Each phone or computer can also turn on **alerts** from the dashboard. These
arrive with the site closed, and tapping one opens the order. On an iPhone or
iPad the site has to be added to the Home Screen first (Share → Add to Home
Screen) and opened from that icon, because Apple only allows alerts from there.

Every row in the queue has an **Open** button (the reference works too) that
leads to the detail view — `/admin/orders/[id]` or `/admin/custom/[id]` — the
only place a full phone number appears and the only way to reach a customer.

**WhatsApp messages** at `/admin/settings/messages`: the wording of the message
for each order status, in English and Arabic, and the first line of a chat a
customer starts from the site. Blanks such as `{name}`, `{total}`, `{payment}`
and `{instapay_link}` are filled in from the order. A misspelt blank is caught
before saving, and any message can go back to its original wording.

**Money** at `/admin/money`: what came in over any dates (this month, last
month, the last 3 months, this year, or a start and end date). It shows the
total, a chart by bake day (by month for longer ranges) with the same figures
as a table, and what each loaf brought in. New orders that haven't been paid
yet are shown apart from the total.

**Products** at `/admin/products`: the baker changes prices, takes a size off
sale, hides or shows a loaf, edits the English and Arabic names, descriptions
and ingredients, adds new loaves, deletes a loaf nobody has ordered, and
manages each loaf's photos (upload, delete, reorder, choose the main one,
describe it for screen readers). Changes show on the site straight away.
Deletes are confirmed in the page itself, not with the browser's own pop-up,
which some browsers (in-app ones on phones especially) silently answer
"Cancel".

**Settings** at `/admin/settings`, including the WhatsApp number, where
customers send money (wallet number, InstaPay address and InstaPay payment
link), and the Instagram, Facebook, TikTok and YouTube profiles shown in the
footer and on the contact page.

Seed an account with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env`,
then `npm run db:seed`.

---

## How things are arranged

```
prisma/schema.prisma     domain model, with v2 delivery notes
prisma/seed.ts           starting products + prices, transcribed from the printed list
src/app/(site)/          customer routes + their chrome (group, not a URL segment)
src/app/admin/           dashboard, order + custom request detail, products, settings, messages, money, alerts, login
src/app/api/             public endpoints, admin login/logout, and the dashboard's live-update check (api/admin/pulse)
src/app/api/product-photos/  admin photo uploads (outside the middleware on purpose)
src/app/media/           photos uploaded in the admin, served from the database
src/components/basket/   client-side basket (localStorage)
src/components/admin/    login form, menu, queue table, live updates, alerts panel, product + photo editors, delete confirmations, settings + message forms, money charts
src/components/forms/    contact + custom order forms, shared submit hook
src/components/order/    checkout — lines, details form, summary, confirmation
src/components/product/  product page — gallery, size/slicing/quantity picker
src/components/site/     header, footer, cards, stepper, sticky bar
src/lib/                 db, auth, password, admin, pricing, validation, phone, dates
src/lib/catalogue.ts     product form rules, slugs, photo order, flavour count copy
src/lib/images.ts        photo checks and re-encoding (sharp), one photo at a time
src/lib/product-photos.ts  stores an uploaded photo against its loaf
src/lib/same-origin.ts   refuses admin uploads sent from other websites
src/lib/errors.ts        one-line error summaries for the server log
src/lib/database-url.ts  gives Prisma's own commands Neon's direct connection, not the pooler
src/lib/socials.ts       turns a pasted profile link or @username into a safe link
src/lib/basket-sync.ts   refreshes a stored basket against the live catalogue
src/lib/features.ts      flags for things hidden but not deleted (slicing)
src/lib/message-templates.ts  the WhatsApp wording, its blanks, and the checks on edited wording
src/lib/payment.ts       turns a pasted InstaPay payment link into a safe https:// one
src/lib/alerts.ts        what a new-order alert says, which push services may receive one, the cap on bursts
src/lib/push.ts          sends alerts (Web Push) and keeps the list of devices that get them
src/lib/pulse.ts         recent arrivals, kept in memory for the dashboard's live updates
src/lib/session-cache.ts admin sessions checked in the last hour, so those updates don't wake the database
src/lib/announce.ts      tells the dashboard, every device with alerts on, and the log about a new request
src/lib/money.ts         the money page's date ranges and sums (money-data.ts loads its orders)
public/admin-sw.js       the admin's service worker: shows an alert and opens the order when it's tapped
src/middleware.ts        first gate on /admin (presence check only)
tests/                   api + admin-auth integration tests (server-actions.mjs calls Server Actions as a page does); tests/unit for the pure rules
design/                  the client's originals + the handoff bundle
```

### A few decisions worth knowing

**Money is never trusted from the client.** `POST /api/orders` accepts variant
ids and quantities only. Totals come from `src/lib/pricing.ts`, which reads
prices from the database. `OrderItem` snapshots the price at submission so
later price edits don't rewrite history.

**The basket is keyed by variant, not product.** The prototype keyed quantity
by product (`qty: { classic: 1, ... }`), which left no way to order a mini loaf
— the homepage mini panel is display-only and the checkout hard-coded "Large".
Minis are ordered from the product page, where the size pills live, so the
basket has to carry the size. See `src/components/basket/BasketProvider.tsx`.

**Slicing is currently hidden, not removed.** `SLICING_ENABLED` in
`src/lib/features.ts` is `false` at the client's request. The pickers don't
render, every new order stores the schema default (`whole`), and all copy
offering slicing is withdrawn — the homepage note, the hero and price-list
straplines, the product eyebrow, the FAQ entry, and the custom-orders line. The
homepage notes row drops from three cards to two.

Two mentions stay on purpose, because neither offers it as a service: the
"cut-side down… or slice and freeze" keeping advice (something the customer
does at home) and the alt text on a photo of a sliced loaf.

The column, the validation and the admin display all remain — orders placed
while it was live still show their real value, and flipping the flag back to
`true` restores everything with no migration.

**The product page steppers behave differently from the card steppers.** On the
cards and order lines the stepper writes straight to the basket; on the product
page it picks a pending quantity that "Add to order" commits, per the design.
Both use the same presentational `Stepper`; `QtyStepper` is the basket-bound
wrapper.

**Order references come from a Postgres sequence**, not `MAX(n)+1`, so
concurrent submissions can't collide. The seed starts it at 1001.

**Double-taps can't produce two orders.** Three layers: the submit handler
guards on a ref (state is stale within a tick, so two clicks would both fire);
the checkout sends a `submissionId` that's unique-indexed, so a genuine race
resolves to one row; and a same-phone/date/total resend inside two minutes is
folded into the original. All three are covered by `npm run test:api`.

**Dates are Cairo calendar dates.** The server runs in UTC; everything
date-shaped goes through `src/lib/dates.ts` so a 23:30 Cairo order isn't judged
against yesterday.

**Phone numbers normalise to E.164.** Six input formats are accepted and stored
as `+201XXXXXXXXX`. See `src/lib/phone.ts`.

**Settings are edited at `/admin/settings`** — lead time, minimum order, bake
days, cut-off, payment destinations, WhatsApp number, socials, city, and the
accent colour — and the WhatsApp wording at `/admin/settings/messages`. No
database client needed.

**The catalogue is edited at `/admin/products`, and the database is the source
of truth.** The seed only creates the starting loaves, so it can be re-run
without undoing the baker's edits. A size that isn't on sale disappears from
the site; a hidden loaf disappears entirely and nothing is deleted. A loaf can
be deleted for good, photos and all, only if nobody has ordered it, because
orders show a loaf's name and size from its records. A loaf can't be shown
with no size on sale. Copy that mentions the range ("Six flavours, two sizes")
is counted from what's on sale.

**Price changes reach baskets that are already open.** A basket in
localStorage carries a snapshot of each loaf's name, price and photo. When a
page loads, the snapshot is refreshed from the live catalogue, and loaves that
are no longer on sale are taken out with a note at checkout saying so. The
server reprices every order regardless; this just keeps what the customer sees
honest. See `src/lib/basket-sync.ts`.

**Uploaded photos are stored in Postgres, not on disk.** Render's disk is wiped
on every deploy, so a file saved there would vanish. Each upload is checked
(JPEG, PNG, WebP or HEIF, at most 8 MB), turned upright, scaled to at most
1600px, re-encoded as JPEG and stripped of metadata such as phone GPS, which
usually leaves 100–300 KB. It's served from `/media/<random id>` with a
year-long immutable cache; `next/image` makes the resized copies, so the
database is rarely read. The admin's browser shrinks the photo before
uploading, which keeps uploads quick on a phone. At up to 8 photos a loaf,
Neon's 0.5 GB free tier has room for thousands.

**Social links accept whatever the baker pastes.** A profile link copied from
the app (tracking parameters and all) or a bare `@username` both work. Only the
username or page path is stored, and the link is rebuilt on the platform's own
`https://` domain when shown, so the field can't be turned into a link to
anywhere else. Leave a box empty to hide that link. See `src/lib/socials.ts`.

**Unanswered client questions live in `SiteSettings`**, not in the markup, and
render as the design's orange `[TBC]` marker while blank. Nothing about lead
time, bake days, payment or location is hard-coded. Verified: filling in a
settings row makes the markers disappear across the FAQ and contact pages, the
explanatory "bracketed items" note hides itself once nothing is outstanding,
and setting `minOrderEgp` immediately starts rejecting undersized orders at the
API. No deploy involved.

**Confirmation happens on WhatsApp, and the site never messages a customer.**
The order detail page composes the message and hands Shaymaa a `wa.me` link
with it prefilled — she edits and sends it herself. The wording follows the
order's status (asking for payment, acknowledging the transfer, or saying it's
ready) and is written in `Order.locale`, so someone who ordered in Arabic gets
Arabic. See `src/lib/whatsapp.ts`.

The wording is the baker's to change, at `/admin/settings/messages`. It's
stored in `SiteSettings.messageTemplates`, only for the boxes that differ from
the original, so improving the original wording in
`src/lib/message-templates.ts` still reaches every message nobody has edited.
Edited wording is checked before it's saved: a blank that doesn't exist (a
typo such as `{nmae}`) is refused rather than sent to a customer as written.

**Payment comes before confirmation.** The message for a new order asks the
customer to transfer the total by mobile wallet or InstaPay and send a
screenshot; Shaymaa marks it confirmed once the money lands. The destinations
come from `walletNumber`, `instapayHandle` and `instapayLink` in settings, and
only the ones actually filled in are listed. The link is a payment link made in
the InstaPay app, which the customer can tap to pay. Because customers tap it,
only a plain `https://` web address is accepted: no other kind of link, and
nothing with a username or password in it (`src/lib/payment.ts`). If neither is set, the message still reads
sensibly ("by wallet or InstaPay") and the dashboard shows a warning linking to
settings — a vague message she can edit beats an invented account number.

> Customers aren't told at checkout that payment is required up front — the
> summary still says collection and payment are agreed on WhatsApp. Fill in
> **Payment note** in settings and it appears on both the checkout and the FAQ.

Customers have no account and no login — there is no customer-facing auth model
at all. They receive nothing automatically, and can't check status; the
reference number is just something to quote on WhatsApp. That's the v1 scope
from the handoff, but it does mean the loop depends entirely on Shaymaa
messaging people. A read-only status link (`/request/<token>`, no login) is the
cheap way to soften that if it becomes a problem.

**The dashboard's live updates don't wake the database.** The check is
`GET /api/admin/pulse`, made every 15 seconds and only while the dashboard is
on screen. Recent arrivals are kept in the server's memory (`src/lib/pulse.ts`),
and a session checked against the database in the last hour is trusted for
this one route (`src/lib/session-cache.ts`), so an open dashboard doesn't use
up Neon's compute hours. After a restart the memory is empty; the page notices
and refreshes once. Signing out stops the updates at once. A session removed
any other way (the password-reset script) can keep receiving them for up to an
hour, unless the site restarts.

**Alerts use Web Push, with no outside account.** The site makes its own key
pair the first time it's needed and keeps it in the database (`PushKeys`).
Each device with alerts on is a `PushSubscription` row, removed when its push
service reports it gone. A subscription may only point at the push services
browsers really use (Google, Mozilla, Apple, Microsoft), because the server
sends a request to that address for every new order. Alerts go out after the
customer has their answer, so a slow or failed alert never affects an order.
A burst sends at most ten alerts in any ten minutes, then one "lots of new
orders" alert, then nothing until the ten minutes have room again, so a flood
of junk orders can't buzz the phone without end. The dashboard still lists
every order. See `src/lib/push.ts` and `public/admin-sw.js`.

**The money page counts what has been paid.** An order counts once it's
confirmed, baked or collected, on its bake day, at the total it was ordered
at. An accepted custom request counts at its quote, on the date it's needed.
Cancelled orders are left out, and new ones are shown apart as waiting for
payment. A range can be up to three years long; up to 31 days, the chart shows
each bake day, and beyond that, each month. See `src/lib/money.ts`.

**The customer chrome is scoped to a `(site)` route group.** The nav, basket
and sticky order bar live in `src/app/(site)/layout.tsx`, not the root layout,
so they don't render over the admin screens — the dashboard had a "20 in basket
· 4,000 EGP" bar across it before this was split. The root layout is just the
document shell. Route groups don't affect URLs: `(site)/price-list` is still
`/price-list`.

**Admin sessions live in the database, not in a signed token.** The cookie
carries an opaque 256-bit value; the `Session` table stores only its SHA-256,
so a dump of that table can't be replayed. Logging out deletes the row, which
means revocation is real rather than "wait for the token to expire". Cookie is
HttpOnly, SameSite=Lax, Secure in production, seven days.

**The middleware is not the authorisation check.** It runs on the Edge runtime
and can't reach Postgres, so all it does is bounce requests carrying no cookie
at all. Anyone hand-crafting a cookie gets past it and is stopped by
`requireAdmin()`, which every admin page and Server Action calls. There are
tests for exactly this — forged cookies must not open the dashboard.

**Photo uploads have their own route, outside the middleware.** They go to
`/api/product-photos/[id]`, which checks the session (and the declared size,
when there is one) before reading anything, then reads no more than the size
limit even when no size is declared. A Server Action reads its whole request first (and
its size limit covers every page), and Next.js reads the whole request for
anything the middleware covers, so either would read megabytes from anyone.
The middleware's buffer is capped at 1 MB (`next.config.ts`); nothing else in
the admin sends more than a few KB.

**Login lockout counts failures only, and a success clears it.** Counting every
attempt would lock out someone who legitimately signs in a few times in an
afternoon, which is useless against an attacker (who only ever fails) and
pushes real people toward simpler passwords. Limits are per-IP and per-account,
so spreading attempts across addresses doesn't buy extra guesses.

**A wrong password and an unknown email are indistinguishable** — same message,
and an unknown email still runs a full hash verification against a decoy so it
takes the same time. No account enumeration by response or by clock.

**Order references are banded.** Orders count from 1001, custom requests from
5001. Both appear in the same admin queue with the same `#nnnn` style but need
different handling (an order is confirmed once it's paid; a custom request
needs a quote first), so a reference says which it is on sight. The seed sets both starting values.

**Slicing is one value per order, shared between two screens.** The design puts
slicing pills on the product page *and* a slicing select on the checkout, but
`Order.slicing` is a single column — there's no per-loaf slicing. Both read and
write the same value on the basket context, so choosing "Sliced" anywhere sets
it for the whole order. Worth confirming with the client: per-loaf slicing
would be an `OrderItem.slicing` column, not a UI tweak.

**Spam control is deliberately loose on IP.** Egyptian mobile carriers use
CGNAT heavily, so one IP can be thousands of real customers. The honeypot
(`website` field, required on every form) and duplicate suppression do the real
work; see the note in `src/lib/rate-limit.ts` before tightening anything.

---

## Before launch

Carried over from the handoff, plus what building it surfaced:

- [ ] **Change the seeded admin password.** `.env` currently holds a
      development placeholder. Set a real one and re-seed before launch.
- [ ] **Rotate the Neon password** if the connection string has been shared.
- [ ] **Put the app behind HTTPS.** The session cookie only sets `Secure` when
      `NODE_ENV=production`; over plain HTTP it would travel in the clear.
- [ ] **Swap the in-memory rate limiter for Redis/Upstash if you run more than
      one instance.** Per-process counters mean N instances allow N× the
      attempts, and a restart clears every lockout.
- [ ] **Product copy sign-off.** Only Double Chocolate has real client copy;
      the other five descriptions in `prisma/seed.ts` are marked
      `copyApproved: false`. The baker can now rewrite them at `/admin/products`.
- [ ] **Two missing photos** — Cheese and Sun-dried Tomato & Cheese are
      standing in with other loaves. Four of the six products also have only
      one photo, so their product page shows no thumbnail strip; the design
      expects four. All of this can now be fixed at `/admin/products`, with no
      deploy.
- [ ] **Settle the accent.** Design tokens say terracotta `#b4643c`; the
      prototype's own prop default was already olive-gold `#8a6b3d`. Change it
      in `SiteSettings.accentColor` — no deploy needed.
- [ ] **Answer the `[TBC]`s at `/admin/settings`**: bake days, order cut-off,
      minimum order, payment note, WhatsApp number, city/area — and the wallet
      number / InstaPay address / InstaPay payment link, without which the
      confirmation message can't tell customers where to send money. Check the social profiles there too:
      Instagram and Facebook start as `@shaymaas.sourdough`, taken from the
      design handoff, and Facebook in particular may live at a different
      address.
- [ ] **Turn on new-order alerts** on the phone that should get them: open
      `/admin` there (on an iPhone, from the Home Screen icon), tap **Turn on
      alerts for this device**, then **Send a test alert**. The older
      `NOTIFY_WEBHOOK_URL` hook (`src/lib/notify.ts`) isn't needed for this and
      can stay unset; unset, it only writes new orders to the log.
- [ ] **Mobile design.** Never designed; the CSS has holding rules only. The
      checkout and steppers were checked at 375px (no horizontal scroll, 44px
      tap targets) but the footer link row still sits under 44px, and the
      header collapses to a basket pill rather than a real menu.
- [ ] **Decide whether slicing comes back.** Hidden via `SLICING_ENABLED`. If
      it returns, also settle whether it's per-order (as built) or per-loaf,
      which would need an `OrderItem.slicing` column.
- [ ] **Check the tagline.** The printed price list appears to read "Naturaly
      Better" (one l) while the prototype uses "Naturally better" — worth
      confirming which is intended before it goes on the site.
- [ ] Set `NEXT_PUBLIC_SITE_URL` in the deploy environment (sitemap, robots, OG tags).

## v2, by design — not built

Delivery is deliberately absent from v1: no address, area, fee or delivery date
anywhere. `Order` already splits `breadTotalEgp` from `totalEgp` so a delivery
fee slots between them; see the commented block in `prisma/schema.prisma`.
Also planned: online payment, customer accounts, full RTL Arabic UI, wholesale
tiers.
