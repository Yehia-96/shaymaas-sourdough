/**
 * Admin authentication tests.
 *
 * These are mostly *negative* tests: the interesting question isn't whether a
 * correct password works, it's whether anything else does. Run against a
 * seeded scratch database with a known admin account.
 *
 *   npm run dev                                          # terminal 1
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run test:auth      # terminal 2
 */
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const EMAIL = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (they must match the seeded account).");
  process.exit(1);
}

let pass = 0;
let fail = 0;
let skipped = 0;
function check(name, ok, detail = "") {
  if (ok) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}  ${detail}`);
  }
}
function skip(name, why) {
  skipped++;
  console.log(`  SKIP  ${name} — ${why}`);
}

/**
 * `next dev` embeds extra server-side data in the RSC/HMR payload that a
 * production build never emits — including rows a server component only read
 * internally. Assertions about what reaches the browser are therefore only
 * meaningful against `next build && next start`.
 */
// A production build content-hashes its chunk filenames; `next dev` serves
// them unhashed (".../chunks/main-app.js").
const isDevServer = await fetch(`${BASE}/`)
  .then((r) => r.text())
  .then((html) => html.includes("/_next/static/chunks/main-app.js"))
  .catch(() => false);

// Fresh /24 per run so the login rate limiter doesn't carry over between runs.
const RUN = 1 + Math.floor(Math.random() * 250);
let n = 0;
const ip = () => `198.18.${RUN}.${++n % 250}`;

const login = (body, addr = ip()) =>
  fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": addr },
    body: JSON.stringify(body),
    redirect: "manual",
  });

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() ?? [];
  const found = raw.find((c) => c.startsWith("shaymaas_admin="));
  return found ? found.split(";")[0] : null;
}

// --- unauthenticated access ------------------------------------------------
for (const path of ["/admin", "/admin?tab=new"]) {
  const r = await fetch(`${BASE}${path}`, { redirect: "manual" });
  const location = r.headers.get("location") ?? "";
  check(
    `GET ${path} redirects to login when signed out`,
    r.status >= 300 && r.status < 400 && location.includes("/admin/login"),
    `${r.status} -> ${location}`,
  );
}

const noAuthApi = await fetch(`${BASE}/api/admin/orders`, { redirect: "manual" });
check("Admin API returns 401 when signed out", noAuthApi.status === 401, String(noAuthApi.status));

// --- forged / junk cookies -------------------------------------------------
// The middleware only checks that a cookie exists, so these get past it. What
// must stop them is requireAdmin() hitting the database.
for (const [label, value] of [
  ["random string", "totally-made-up-token"],
  ["empty-ish", "x"],
  ["sql-ish", "' OR 1=1 --"],
  ["long random", "a".repeat(400)],
]) {
  const r = await fetch(`${BASE}/admin`, {
    headers: { cookie: `shaymaas_admin=${encodeURIComponent(value)}` },
    redirect: "manual",
  });
  const location = r.headers.get("location") ?? "";
  check(
    `Forged cookie (${label}) does not grant access`,
    r.status >= 300 && r.status < 400 && location.includes("/admin/login"),
    `${r.status} -> ${location}`,
  );
}

// --- bad credentials -------------------------------------------------------
const wrongPassword = await login({ email: EMAIL, password: "definitely-not-it" });
check("Wrong password is rejected", wrongPassword.status === 401, String(wrongPassword.status));
check("Wrong password sets no cookie", cookieFrom(wrongPassword) === null);

const unknownEmail = await login({ email: "nobody@example.com", password: PASSWORD });
check("Unknown email is rejected", unknownEmail.status === 401, String(unknownEmail.status));

const wrongBody = await wrongPassword.json();
const unknownBody = await unknownEmail.json();
check(
  "Same message for wrong password and unknown email (no enumeration)",
  wrongBody.error === unknownBody.error,
  `${wrongBody.error} vs ${unknownBody.error}`,
);

const malformed = await login({ email: "not-an-email", password: "x" });
check("Malformed email returns 422", malformed.status === 422, String(malformed.status));

// --- successful login ------------------------------------------------------
const good = await login({ email: EMAIL, password: PASSWORD });
check("Correct credentials return 200", good.status === 200, String(good.status));

const cookie = cookieFrom(good);
check("Login sets a session cookie", Boolean(cookie), String(cookie));

const rawSetCookie = (good.headers.getSetCookie?.() ?? []).join(";");
check("Cookie is HttpOnly", /HttpOnly/i.test(rawSetCookie), rawSetCookie.slice(0, 120));
check("Cookie is SameSite=Lax", /SameSite=Lax/i.test(rawSetCookie));

const token = cookie?.split("=")[1] ?? "";
check("Session token is long and random", token.length >= 40, `length ${token.length}`);

// --- email is case-insensitive --------------------------------------------
const upper = await login({ email: EMAIL.toUpperCase(), password: PASSWORD });
check("Email is case-insensitive", upper.status === 200, String(upper.status));

// --- authenticated access --------------------------------------------------
const dash = await fetch(`${BASE}/admin`, { headers: { cookie }, redirect: "manual" });
check("Dashboard loads with a valid session", dash.status === 200, String(dash.status));

const html = await dash.text();
check("Dashboard renders the heading", html.includes("Bakery dashboard"));
if (isDevServer) {
  skip(
    "Dashboard masks phone numbers",
    "dev server embeds server data in the RSC payload; run against `next build && next start`",
  );
} else {
  check(
    "Dashboard masks phone numbers",
    !/\+201\d{9}/.test(html),
    "an unmasked E.164 number appeared in the HTML",
  );
}

const loginWhileIn = await fetch(`${BASE}/admin/login`, { headers: { cookie }, redirect: "manual" });
check(
  "Login page redirects away when already signed in",
  loginWhileIn.status >= 300 && loginWhileIn.status < 400,
  String(loginWhileIn.status),
);

// --- open redirect ---------------------------------------------------------
for (const [label, target] of [
  ["absolute url", "https://evil.example/steal"],
  ["protocol-relative", "//evil.example"],
  ["backslash", "/\\evil.example"],
  ["non-admin path", "/order"],
]) {
  const r = await fetch(`${BASE}/admin/login?next=${encodeURIComponent(target)}`, {
    headers: { cookie },
    redirect: "manual",
  });
  const location = r.headers.get("location") ?? "";
  check(
    `?next= cannot redirect off-site (${label})`,
    !location.includes("evil.example") && !location.includes("/order"),
    location,
  );
}

// --- logout revokes --------------------------------------------------------
const loggedOut = await fetch(`${BASE}/api/admin/logout`, {
  method: "POST",
  headers: { cookie },
  redirect: "manual",
});
check("Logout returns 200", loggedOut.status === 200, String(loggedOut.status));

const afterLogout = await fetch(`${BASE}/admin`, { headers: { cookie }, redirect: "manual" });
check(
  "The old cookie stops working after logout (server-side revocation)",
  afterLogout.status >= 300 && afterLogout.status < 400,
  `${afterLogout.status} -> ${afterLogout.headers.get("location")}`,
);

// --- logout must not be GET-able ------------------------------------------
const getLogout = await fetch(`${BASE}/api/admin/logout`, { redirect: "manual" });
check("Logout rejects GET", getLogout.status === 405, String(getLogout.status));

// --- brute force -----------------------------------------------------------
// Aimed at a throwaway address, not the real account: locking the real one is
// exactly what the limiter is supposed to do, and it would then block the next
// run of this suite for fifteen minutes.
const bruteIp = ip();
const bruteEmail = `brute-${Date.now()}@example.com`;
let limited = false;
for (let i = 0; i < 15; i++) {
  const r = await login({ email: bruteEmail, password: `guess-${i}` }, bruteIp);
  if (r.status === 429) {
    limited = true;
    break;
  }
}
check("Repeated failed logins get rate-limited", limited);

// A wrong password must not lock out the person who then types it correctly.
const recoverIp = ip();
await login({ email: EMAIL, password: "one-typo" }, recoverIp);
const recovered = await login({ email: EMAIL, password: PASSWORD }, recoverIp);
check(
  "A failed attempt doesn't block the correct password",
  recovered.status === 200,
  String(recovered.status),
);

console.log(
  `\n${pass} passed, ${fail} failed${skipped ? `, ${skipped} skipped` : ""}` +
    (isDevServer ? "  (dev server — run against a production build for the full set)" : ""),
);
process.exit(fail === 0 ? 0 : 1);
