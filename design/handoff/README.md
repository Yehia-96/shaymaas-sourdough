# Handoff: Shaymaa's Sourdough — website + order backend

## Overview
A small bilingual (English / Arabic) sourdough bakery site for Shaymaa's Sourdough. Customers browse the loaf range, open a product page, build an order (loaf + size + quantity + slicing), and submit an **order request** — nothing is charged online. The baker reviews requests in an internal dashboard, confirms them, and works from a generated bake sheet.

**Delivery is deliberately out of scope for v1.** There is no address, area, delivery date, delivery fee or shipping logic anywhere in the design. Collection and payment are agreed with the customer over WhatsApp after a request is confirmed. Design the schema so delivery can be added later (see "Planned for v2") without a rewrite.

## About the Design Files
The files in this bundle are **design references created in HTML** — prototypes showing intended look and behavior, not production code to copy directly. The task is to **recreate these designs in the target codebase's environment** and build the backend behind them. If no codebase exists yet, pick the stack per "Recommended stack" below.

`Shaymaas Sourdough Site.dc.html` is the chosen direction (internally "Warm Shop"). `Shaymaas Sourdough.dc.html` holds the three original homepage proposals (1a Heirloom, 1b Bakehouse Editorial, 1c Warm Shop) — reference only; 1c was selected.

## Fidelity
**High-fidelity.** Colors, type, spacing and interactions in the prototype are final intent for desktop. Recreate the UI closely using the codebase's own component patterns. Mobile layouts were not designed — see "Responsive behavior".

## Recommended stack
The frontend is plain HTML/CSS/JS, so either candidate the client asked about works:

- **If the team is already .NET:** ASP.NET Core 8 Web API + EF Core + SQL Server or PostgreSQL, with Blazor (Server or WASM) for the customer site and admin. Blazor is the better pick only when .NET is already the team's home.
- **Otherwise (recommended default):** Node 20 + Express or Fastify + PostgreSQL (Prisma or Drizzle), with a React/Vite frontend. Lighter to host and staff for a shop this size.

Either way: one API, two frontend surfaces (public site, admin dashboard behind auth). No payment gateway in v1.

## Domain model

### Product
| field | type | notes |
|---|---|---|
| id | uuid / int | |
| slug | string | e.g. `double-chocolate` |
| nameEn | string | "Double Chocolate Sourdough" |
| nameAr | string | "ساوردو شوكولاتة دوبل" |
| descriptionEn / descriptionAr | text | product page copy |
| ingredientsEn / ingredientsAr | text | shown on product page |
| isActive | bool | hides from menu without deleting |
| sortOrder | int | menu order |

### ProductVariant
One row per size. Prices are **EGP integers** (no decimals in the design).
| field | type | notes |
|---|---|---|
| id | uuid / int | |
| productId | fk | |
| size | enum | `large` (800–1000 g) / `mini` (400–500 g) |
| priceEgp | int | |
| isActive | bool | |

Seed data (exactly as printed on the client's price list):

| Product | EN | AR | large | mini |
|---|---|---|---|---|
| classic | Classic Sourdough | ساوردو سادة | 180 | 120 |
| whole-wheat | Whole Wheat Sourdough | ساوردو قمح كامل | 200 | 140 |
| cheese | Cheese Sourdough | ساوردو جبن | 260 | 160 |
| olive | Olive Sourdough | ساوردو زيتون | 260 | 160 |
| tomato-cheese | Sun-dried Tomato & Cheese Sourdough | ساوردو طماطم مجففة وجبن | 300 | 180 |
| double-chocolate | Double Chocolate Sourdough | ساوردو شوكولاتة دوبل | 300 | 180 |

### ProductImage
`id, productId, url, alt, isPrimary, sortOrder`. The design uses one primary image per product plus 3 gallery images on the product page.

### Order (an order *request*)
| field | type | notes |
|---|---|---|
| id | uuid | |
| reference | string | human number shown in admin, e.g. `#1042`; sequential |
| customerName | string | required |
| customerPhone | string | required — WhatsApp number, Egyptian formats; store E.164 |
| wantedDate | date | required, must be ≥ now + leadTimeHours (48 by default) |
| slicing | enum | `whole` / `sliced` — free of charge |
| notes | text | optional, "notes for the baker" |
| status | enum | `new` → `confirmed` → `baked` → `collected`, plus `cancelled` |
| totalEgp | int | computed server-side from items; never trust the client |
| createdAt / updatedAt | timestamp | |
| locale | enum | `en` / `ar` — which language they ordered in |

### OrderItem
`id, orderId, productVariantId, quantity (int ≥ 1), unitPriceEgp (snapshot), lineTotalEgp`.
Snapshot the price at submission time so later price changes don't rewrite history.

### CustomRequest
From the Custom orders page: `id, name, phone, occasion (gathering | gift | cafe | other), dateNeeded, message, status (new | quoted | accepted | declined), quoteEgp (nullable), createdAt`. Shows in the admin queue alongside orders, with value displayed as "quote" until priced.

### ContactMessage
From the Contact page: `id, name, contact (phone or email), message, isRead, createdAt`.

### AdminUser
`id, email, passwordHash, displayName, role (owner | staff), lastLoginAt`. Single owner account is enough for v1; hash with Argon2id or bcrypt.

## API surface

Public (no auth, rate-limited):
- `GET /api/products` — active products with variants and images, both languages. Powers home grid + price list.
- `GET /api/products/:slug` — one product for the detail page.
- `POST /api/orders` — body: `{ customerName, customerPhone, wantedDate, slicing, notes, locale, items: [{ productVariantId, quantity }] }`. Recomputes totals server-side, assigns `reference`, returns `{ reference, totalEgp, status: "new" }`.
- `POST /api/custom-requests`
- `POST /api/contact`
- `GET /api/settings/public` — lead time hours, bake days, order cut-off, payment note, Instagram handle, WhatsApp number. Everything the FAQ page shows as `[TBC]` should come from here so the baker can edit it without a deploy.

Admin (auth required):
- `POST /api/admin/login`, `POST /api/admin/logout`
- `GET /api/admin/orders?status=new|confirmed|all&date=` — list for the dashboard tabs
- `GET /api/admin/orders/:id`
- `PATCH /api/admin/orders/:id` — `{ status }` transitions; `confirm` is the primary action
- `GET /api/admin/bake-sheet?date=YYYY-MM-DD` — aggregated `[{ productName, size, quantity }]` for confirmed orders on that bake date
- `GET /api/admin/stats` — new count, confirmed count, loaves to bake, total value (the four dashboard cards)
- `GET/PATCH /api/admin/products/:id` — toggle active, edit prices and copy
- `GET /api/admin/custom-requests`, `PATCH /api/admin/custom-requests/:id` (quote / status)

## Validation rules
- Name: 2–80 chars. Phone: valid Egyptian mobile; normalise to E.164.
- `wantedDate`: date only, ≥ now + `leadTimeHours` (default 48, configurable in settings), not in the past, not more than 90 days out.
- At least one order item; quantity 1–20 per line; reject inactive or unknown variants.
- Totals always recomputed server-side; the client's total is ignored.
- Spam control: rate-limit by IP, honeypot field, and reject duplicate identical submissions within 2 minutes.

## Notifications (v1, simple)
On `POST /api/orders` success: email or a WhatsApp Business / Twilio message to the baker with reference, customer, items and wanted date. Customer sees an on-page confirmation only ("we'll confirm on WhatsApp within a few hours") — no transactional email needed in v1. Keep the notifier behind an interface so a WhatsApp provider can be swapped in.

## Bilingual requirements
- Every customer-facing product string exists in both `en` and `ar`. The prototype shows the Arabic name under each English name simultaneously (side-by-side bilingual, per the client's printed price list).
- A full Arabic UI with `dir="rtl"` is planned; the header already has an `العربية` switch. Return both languages from the API rather than negotiating server-side.
- Arabic text renders in Noto Naskh Arabic; keep numerals Western (180, not ١٨٠) as the design does.

## Screens

### 1. Home
Sticky header (logo, nav: Home / Price list / Custom orders / Ordering & FAQ / Contact / العربية / Basket pill with live count). Hero: two-column grid, left = pill badge "Baked to order · please allow 48 hours", 68px serif headline, body copy, Arabic subline, two buttons ("Start an order" dark pill, "See the price list" outlined); right = 440px rounded photo. Then "Large loaves" heading and a 3-column card grid — each card: photo 200px, English name (24px serif), Arabic name, price + quantity stepper (−/count/+). Cards for Classic and Double Chocolate link to the product page. Then a mini-loaf panel (cream, 28px radius) with all six mini prices, and three bordered notes: Sliced upon request / Custom orders / Keeping it fresh.

### 2. Price list
Centred title EN + AR, a **Large / Mini** toggle (selected pill is dark filled), and a bilingual table: English name | EGP | Arabic name. Footer strip: "Prices in EGP. Baked to order — allow 48 hours." + "Start an order".

### 3. Product detail
Back link, two columns. Left: 520px main photo + 4 thumbnails (first selected, 2px accent outline). Right: eyebrow, 50px serif title, Arabic name, description, **Size** pills (Large 300 / Mini 180 — selected pill has 2px dark border), **Slicing** pills (Whole loaf / Sliced), quantity stepper + "Add to order", then two cream info tiles (Ingredients, Keeping).

### 4. Order (checkout)
Two columns. Left: item table (thumb | name EN+AR | size | stepper | line total), "+ Add another loaf from the price list", then **Your details** form — Name, Phone/WhatsApp, "When would you like it?", Slicing select, Notes textarea. Right: sticky summary card — Loaves count, Bread total, Total, the 48-hour note, "Send order request" (terracotta pill), and a success message after submit.

### 5. Custom orders
Cream hero panel with copy + photo, three bordered cards (Gatherings / Gifting / Cafés & kitchens), then a request form: Name, Phone, Occasion select, Date needed, "What do you have in mind?" textarea, "Send request".

### 6. Ordering & FAQ
Two columns: a white bordered card of Q&A rows (lead time, minimum order, slicing, freshness, ingredients, payment) with some Arabic answers, and a cream "Bake days" side panel (Order by / We bake) + "Start an order". Values in mono orange brackets are placeholders for real settings.

### 7. Contact
Left: intro + three cream tiles (WhatsApp, Instagram & Facebook @shaymaas.sourdough, Based in). Right: message form (Name, Phone or email, Message, Send message).

### 8. Admin dashboard
Reached from the footer "Admin" link; must sit behind login in production. Eyebrow + "Bakery dashboard", four stat cards (New requests, Confirmed for next bake, Loaves to bake, Value EGP), filter tabs (All / New requests / Confirmed), and an order table: Order ref (mono) | Customer name + masked phone | Items | Wanted date | EGP | Status pill + action ("Confirm" / "Reply"). Below: "Bake sheet" card aggregating loaves for the next bake day, and a "Notes" card.

## Interactions & Behavior
- Nav and footer links switch pages; page changes scroll to top.
- Steppers change quantity, floor 0, and recompute basket count and total immediately (currently client-side; back with the API).
- The dark sticky order bar appears only when the basket is non-empty: "N in basket · TOTAL EGP · baked to order, 48h notice" with Clear and Review order.
- Size and status pills must reflect real selection state (selected = filled dark or 2px dark border).
- "Send order request" posts, then shows an inline success note; disable the button while in flight and on repeat submit.
- Hover: outlined buttons shift border/text to the accent; dark buttons darken to `#1f1811`.
- No animations beyond default state changes.

## State Management
Client: `page`, `size` (large|mini), `adminTab` (all|new|confirmed), `qty` map keyed by product, `submitted`. Server owns products, orders, statuses, settings, totals.

## Design Tokens
Colors: page `#fffdfa`; panels `#fff8ee`; card white `#fff`; admin page `#fbf8f3`; ink `#33291f`; body text `#6d6055`; muted `#8a7d70`; faint `#9a8b7c` / `#a3917c`; borders `#f0e5d7`, `#f6ede0`, `#e3d5c2`, `#eaddc9`; accent terracotta `#b4643c` (hover `#8a5330`); CTA orange `#e08a5a` (hover `#c9764a`); dark button `#33291f` (hover `#1f1811`); status new `#f6e6d6` on `#8a5330`; status confirmed `#e6efe0` on `#4a6b46`.
Note: the accent is exposed as a tweakable prop; the client has been trying `#8a6b3d` (olive-gold) as an alternative — confirm before locking.

Typography: **Newsreader** (serif, 300–500) for headings, prices in serif contexts and product names; **Outfit** (300–600) for UI and body; **Noto Naskh Arabic** for all Arabic; **IBM Plex Mono** for references, phone numbers and placeholder markers. Scale: 68px hero / 52px page title / 46–42px section title / 38–36px panel title / 24–23px card title / 18–16px body / 15px UI / 13–12px eyebrow (0.14–0.24em tracking, uppercase).

Spacing: page gutter 44px; section padding 40–64px; card padding 20–30px; grid gap 22px (cards), 16px (forms/tiles). Radii: 28px large panels, 24px cards, 22px admin cards/sticky bar, 16–14px tiles/inputs, 999px pills. Shadow: sticky bar `0 20px 40px -24px rgba(51,41,31,0.7)`; elsewhere borders instead of shadows.

## Responsive behavior
Designed at ~1180px desktop only. For mobile: collapse two-column heroes and the checkout to one column, product grid to one or two columns, nav to a menu, keep the sticky order bar full-width, and never let tap targets fall below 44px.

## Assets
Real photography supplied by the client, in `uploads/`: `1.jpeg` (classic loaf — homepage hero), `3.jpeg` (golden crust close-up — Classic card), `2.jpeg` (seeded whole wheat), `9.jpeg` (olive), `4.jpeg` (double chocolate — product page main), `7.jpeg` (studio four-up — custom orders), `8.jpeg` (crumb shot), `10.jpeg` (two floured loaves — currently standing in on the Cheese card), `5.jpeg` (seeded loaf — standing in on Sun-dried Tomato & Cheese). **Missing:** real Cheese and Sun-dried Tomato & Cheese photos. `Price_list.jpeg` is the client's printed price list — the source of truth for names and prices. Fonts are Google Fonts; no icon set is used.

## Open questions for the client
Bake days and order cut-off, minimum order, payment methods, WhatsApp number, city/area, and whether the accent stays terracotta. Everything unknown appears in the prototype as mono orange `[TBC]` text — surface these as editable settings rather than hard-coding them.

## Planned for v2 (design accordingly, don't build)
Delivery: areas/zones with fees, address capture, delivery vs collection choice, delivery date separate from bake date. Also: online payment, customer accounts and order history, full RTL Arabic UI, wholesale pricing tiers.

## Files
- `Shaymaas Sourdough Site.dc.html` — the chosen design, all 8 screens, with working client-side basket and admin filters
- `Shaymaas Sourdough.dc.html` — the three original homepage proposals (1c selected)
- `support.js` — runtime for the prototype only; do not port
- `uploads/` — client photography and the printed price list
