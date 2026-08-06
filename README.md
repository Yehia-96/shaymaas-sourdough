# Shaymaa's Sourdough

Bilingual (EN/AR) bakery site with an order-request backend. Customers browse
the range, build a basket and submit a request; nothing is charged online. The
baker confirms on WhatsApp and works from a bake sheet.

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

The seed is idempotent — safe to re-run.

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
| `npm run db:seed` | Seed products, variants, images, settings |
| `npm run db:studio` | Browse the data |
| `npm run test:api` | 45 integration tests against a running server (writes rows — scratch DB only) |
| `npm run test:auth` | 31 admin-auth tests, mostly negative; needs `ADMIN_EMAIL` + `ADMIN_PASSWORD` |

> `test:auth` skips one check against `next dev`: the dev server embeds
> server-side data in the RSC payload that a production build never emits, so
> "does the dashboard leak phone numbers" is only meaningful against
> `npm run build && npm start`. Run it there before shipping.
| `npm run db:clear-requests` | Delete all orders/requests/messages and reset references (keeps catalogue) |

**Deploying:** see [DEPLOY.md](DEPLOY.md) — a free Oracle Cloud VM + Neon +
Cloudflare, via Docker and Caddy. Migrations are baselined (`0_init` is
recorded as applied against the current database), so releases run
`prisma migrate deploy` rather than `db push`.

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
custom request all work.

Clicking a reference opens the detail view — `/admin/orders/[id]` or
`/admin/custom/[id]` — which is the only place a full phone number appears and
the only way to reach a customer.

Seed an account with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env`,
then `npm run db:seed`.

---

## How things are arranged

```
prisma/schema.prisma     domain model, with v2 delivery notes
prisma/seed.ts           products + prices, transcribed from the printed list
src/app/(site)/          customer routes + their chrome (group, not a URL segment)
src/app/admin/           dashboard, order + custom request detail, settings, login
src/app/api/             public endpoints and admin login/logout
src/components/basket/   client-side basket (localStorage)
src/components/admin/    login form, queue table, custom request actions
src/components/forms/    contact + custom order forms, shared submit hook
src/components/order/    checkout — lines, details form, summary, confirmation
src/components/product/  product page — gallery, size/slicing/quantity picker
src/components/site/     header, footer, cards, stepper, sticky bar
src/lib/                 db, auth, password, admin, pricing, validation, phone, dates
src/lib/features.ts      flags for things hidden but not deleted (slicing)
src/middleware.ts        first gate on /admin (presence check only)
tests/                   api + admin-auth integration tests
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
accent colour. No database client needed.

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

**Payment comes before confirmation.** The message for a new order asks the
customer to transfer the total by mobile wallet or InstaPay and send a
screenshot; Shaymaa marks it confirmed once the money lands. The destinations
come from `walletNumber` and `instapayHandle` in settings, and only the ones
actually filled in are listed. If neither is set, the message still reads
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
different actions ("Confirm" vs "Reply"), so a reference says which it is on
sight. The seed sets both starting values.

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
      the other five descriptions in `prisma/seed.ts` are marked `copyApproved: false`.
- [ ] **Two missing photos** — Cheese and Sun-dried Tomato & Cheese are
      standing in with other loaves. Four of the six products also have only
      one photo, so their product page shows no thumbnail strip; the design
      expects four.
- [ ] **Settle the accent.** Design tokens say terracotta `#b4643c`; the
      prototype's own prop default was already olive-gold `#8a6b3d`. Change it
      in `SiteSettings.accentColor` — no deploy needed.
- [ ] **Answer the `[TBC]`s at `/admin/settings`**: bake days, order cut-off,
      minimum order, payment note, WhatsApp number, city/area — and the wallet
      number / InstaPay address, without which the confirmation message can't
      tell customers where to send money.
- [ ] **Wire the notifier.** `NOTIFY_WEBHOOK_URL` unset just logs to the
      console. See `src/lib/notify.ts`.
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
