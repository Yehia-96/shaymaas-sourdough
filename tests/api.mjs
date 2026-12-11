/**
 * API integration tests.
 *
 * Hits a running server against a seeded database — no test framework, no
 * mocks, just the real routes. Writes real rows, so point it at a scratch
 * database, never production.
 *
 *   npm run build && npm start          # terminal 1
 *   npm run test:api                    # terminal 2
 *
 * Override the target with BASE_URL. Each case sends its own x-forwarded-for
 * so the rate limiter doesn't mask the behaviour under test.
 */
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";

let pass = 0;
let fail = 0;

function check(name, ok, detail = "") {
  if (ok) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}  ${detail}`);
  }
}

// Each run gets its own /24 out of the benchmark range. The rate limiter's
// window is ten minutes and lives in the server's memory, so re-running the
// suite against the same server would otherwise accumulate against the same
// addresses and start returning 429s partway through.
const RUN_OCTET = 1 + Math.floor(Math.random() * 250);
let ipCounter = 0;
const nextIp = () => `198.18.${RUN_OCTET}.${++ipCounter % 250}`;

/**
 * A valid Egyptian mobile that hasn't been used before.
 *
 * Tests that need to create a *new* order must not reuse a number, or the
 * server's 2-minute duplicate suppression will correctly fold them into an
 * earlier run's order and the assertion will look like a failure.
 */
const freshPhone = () =>
  `01${[0, 1, 2, 5][Math.floor(Math.random() * 4)]}${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

const post = (path, body, ip = nextIp()) =>
  fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

// --- catalogue -------------------------------------------------------------
const { products } = await fetch(`${BASE}/api/products`).then((r) => r.json());
check("GET /api/products returns 6 products", products.length === 6, `got ${products.length}`);

const classic = products.find((p) => p.slug === "classic");
check("Arabic name round-trips through Postgres", classic.nameAr === "ساوردو سادة", classic.nameAr);
check("Arabic prose keeps Arabic-Indic digits", classic.descriptionAr.includes("٢٤"));

const large = classic.variants.find((v) => v.size === "large");
const mini = classic.variants.find((v) => v.size === "mini");
check("Classic large = 180 EGP", large.priceEgp === 180, String(large.priceEgp));
check("Classic mini = 120 EGP", mini.priceEgp === 120, String(mini.priceEgp));

const choc = products.find((p) => p.slug === "double-chocolate");
const chocLarge = choc.variants.find((v) => v.size === "large");
check("Double chocolate large = 300 EGP", chocLarge.priceEgp === 300);
check("Every product has both sizes", products.every((p) => p.variants.length === 2));
check("Every product has a primary image", products.every((p) => p.images.some((i) => i.isPrimary)));

// --- settings --------------------------------------------------------------
const settings = await fetch(`${BASE}/api/settings/public`).then((r) => r.json());
check("Settings expose leadTimeHours", settings.leadTimeHours === 48);
check("Settings expose an order window", Boolean(settings.orderWindow?.earliest));
check(
  "Settings leak no password/hash fields",
  !JSON.stringify(settings).toLowerCase().includes("hash"),
);

// Social links are rebuilt from the stored handle, never echoed from input, so
// each one must point at its own platform over https.
const SOCIAL_HOSTS = {
  instagram: "www.instagram.com",
  facebook: "www.facebook.com",
  tiktok: "www.tiktok.com",
  youtube: "www.youtube.com",
};
check("Settings expose a socials list", Array.isArray(settings.socials), typeof settings.socials);
check(
  "Every social link is https on its own platform",
  (settings.socials ?? []).every((s) => {
    const url = new URL(s.url);
    return url.protocol === "https:" && url.host === SOCIAL_HOSTS[s.platform];
  }),
  JSON.stringify(settings.socials),
);

const soon = settings.orderWindow.earliest;
const base = { customerName: "Nour Abdelrahman", wantedDate: soon, slicing: "sliced", locale: "en" };
const item = (id, quantity = 1) => [{ productVariantId: id, quantity }];

// --- happy path ------------------------------------------------------------
const ok = await post("/api/orders", {
  ...base,
  customerPhone: freshPhone(),
  items: [
    { productVariantId: large.id, quantity: 2 },
    { productVariantId: chocLarge.id, quantity: 1 },
  ],
});
check("Valid order returns 201", ok.status === 201, JSON.stringify(ok.json));
check("Total computed server-side", ok.json?.totalEgp === 180 * 2 + 300, String(ok.json?.totalEgp));
check("Status is new", ok.json?.status === "new");
check("Reference is a #nnnn string", /^#\d{4,}$/.test(ok.json?.reference ?? ""), ok.json?.reference);

// --- the client cannot set the price ---------------------------------------
const tampered = await post("/api/orders", {
  ...base,
  customerName: "Price Tamperer",
  customerPhone: freshPhone(),
  totalEgp: 1,
  breadTotalEgp: 1,
  items: [{ productVariantId: large.id, quantity: 1, unitPriceEgp: 1, lineTotalEgp: 1 }],
});
check("Client-supplied total is ignored", tampered.json?.totalEgp === 180, JSON.stringify(tampered.json));

// --- duplicate suppression -------------------------------------------------
const dupeIp = nextIp();
const dupePayload = {
  ...base,
  customerName: "Dupe Test",
  customerPhone: freshPhone(),
  items: item(mini.id, 3),
};
const first = await post("/api/orders", dupePayload, dupeIp);
const second = await post("/api/orders", dupePayload, dupeIp);
check("Duplicate returns the original reference", second.json?.reference === first.json?.reference);
check("Duplicate is flagged", second.json?.duplicate === true);

// --- idempotency: concurrent double-tap ------------------------------------
// Six requests fired at once with one submissionId. The timestamp heuristic
// above is a read-then-write and would let some of these through; the unique
// index on submissionId is what makes exactly one win.
const submissionId = crypto.randomUUID();
const racePayload = {
  submissionId,
  ...base,
  customerName: "Race Condition",
  customerPhone: freshPhone(),
  items: item(large.id),
};
const raced = await Promise.all(
  Array.from({ length: 6 }, () => post("/api/orders", racePayload, nextIp())),
);
const raceRefs = new Set(raced.map((r) => r.json?.reference));
check("Concurrent double-tap yields one reference", raceRefs.size === 1, JSON.stringify([...raceRefs]));
check("Exactly one of them is the creator", raced.filter((r) => r.status === 201).length === 1,
  JSON.stringify(raced.map((r) => r.status)));
check("The rest report duplicate", raced.filter((r) => r.json?.duplicate).length === 5);

// --- validation ------------------------------------------------------------
for (const [name, payload, want] of [
  ["Past date rejected", { ...base, customerPhone: "01012345678", wantedDate: "2020-01-01", items: item(large.id) }, 422],
  ["Date beyond 90 days rejected", { ...base, customerPhone: "01012345678", wantedDate: "2099-01-01", items: item(large.id) }, 422],
  ["Non-Egyptian mobile rejected", { ...base, customerPhone: "079 1234 5678", items: item(large.id) }, 422],
  ["Landline rejected", { ...base, customerPhone: "0223456789", items: item(large.id) }, 422],
  ["Empty basket rejected", { ...base, customerPhone: "01012345678", items: [] }, 422],
  ["Quantity over 20 rejected", { ...base, customerPhone: "01012345678", items: item(large.id, 99) }, 422],
  ["Quantity of 0 rejected", { ...base, customerPhone: "01012345678", items: item(large.id, 0) }, 422],
  ["Repeated variant line rejected", { ...base, customerPhone: "01012345678", items: [...item(large.id), ...item(large.id)] }, 422],
  ["Name under 2 chars rejected", { ...base, customerName: "N", customerPhone: "01012345678", items: item(large.id) }, 422],
  ["Unknown variant returns 409", { ...base, customerPhone: "01012345678", items: item("does-not-exist") }, 409],
  ["Bad slicing value rejected", { ...base, customerPhone: "01012345678", slicing: "cubed", items: item(large.id) }, 422],
  ["Non-UUID submissionId rejected", { ...base, submissionId: "not-a-uuid", customerPhone: "01012345678", items: item(large.id) }, 422],
]) {
  const r = await post("/api/orders", payload);
  check(name, r.status === want, `got ${r.status} ${JSON.stringify(r.json)}`);
}

const leadErr = await post("/api/orders", {
  ...base, customerPhone: "01012345678", wantedDate: "2020-01-01", items: item(large.id),
});
check("Lead-time error names the earliest date", leadErr.json?.fields?.wantedDate?.includes(soon));

// --- honeypot --------------------------------------------------------------
const bot = await post("/api/orders", {
  ...base, customerPhone: "01555555555", website: "http://spam.example", items: item(large.id),
});
check("Honeypot answers 200 without creating", bot.status === 200 && bot.json?.reference === "#0000");

// --- phone normalisation ---------------------------------------------------
const phoneIp = nextIp();
const refs = [];
for (const form of [
  "01012345678", "+201012345678", "00201012345678",
  "201012345678", "010-1234-5678", "(010) 1234 5678",
]) {
  const r = await post("/api/orders", {
    ...base, customerName: "Phone Form", customerPhone: form, items: item(large.id),
  }, phoneIp);
  refs.push(r.json?.reference);
}
check("All six phone formats accepted", refs.every(Boolean), JSON.stringify(refs));
check("All six normalise to one number", new Set(refs).size === 1, JSON.stringify(refs));

// --- rate limiting ---------------------------------------------------------
const floodIp = nextIp();
let limited = false;
for (let i = 0; i < 25; i++) {
  const r = await post("/api/orders", {
    ...base, customerName: `Flood ${i}`, customerPhone: "01098765432",
    items: item(large.id, (i % 20) + 1),
  }, floodIp);
  if (r.status === 429) { limited = true; break; }
}
check("Rate limiter fires on a flood", limited);

// --- other endpoints -------------------------------------------------------
// Unique message: /api/contact also collapses an identical resend inside two
// minutes, which would turn a re-run into a 200 and look like a failure.
const contact = await post("/api/contact", {
  name: "Mariam",
  contact: "mariam@example.com",
  message: `Do you deliver to Maadi? (${crypto.randomUUID()})`,
});
check("POST /api/contact returns 201", contact.status === 201, String(contact.status));

const contactDupe = { name: "Mariam", contact: "dupe@example.com", message: `Same text ${crypto.randomUUID()}` };
await post("/api/contact", contactDupe);
const contactAgain = await post("/api/contact", contactDupe);
check("Identical contact resend is collapsed", contactAgain.json?.duplicate === true);

const custom = await post("/api/custom-requests", {
  name: "Kareem", phone: freshPhone(), occasion: "gathering",
  dateNeeded: soon, message: "Twenty people, mixed loaves please.",
});
check("POST /api/custom-requests returns 201", custom.status === 201, JSON.stringify(custom.json));

const badOccasion = await post("/api/custom-requests", {
  name: "Kareem", phone: "01212345678", occasion: "wedding",
  dateNeeded: soon, message: "Twenty people, mixed loaves please.",
});
check("Unknown occasion rejected", badOccasion.status === 422);

const malformed = await fetch(`${BASE}/api/orders`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
  body: "{not json",
});
check("Malformed JSON returns 400", malformed.status === 400, String(malformed.status));

const missing = await fetch(`${BASE}/api/products/not-a-loaf`);
check("Unknown product slug returns 404", missing.status === 404);

const bySlug = await fetch(`${BASE}/api/products/classic`).then((r) => r.json());
check("GET /api/products/:slug returns the product", bySlug.product?.nameAr === "ساوردو سادة");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
