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
import http from "node:http";
import https from "node:https";
import sharp from "sharp";
import { callAction, findActionId, redirectTarget } from "./server-actions.mjs";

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

/** POSTs a would-be photo to the upload route for a loaf. */
const uploadPhoto = (productId, { bytes = new Uint8Array([0xff, 0xd8, 0xff]), name = "test.jpg", headers = {} } = {}) => {
  const form = new FormData();
  form.set("photo", new Blob([bytes], { type: "image/jpeg" }), name);
  return fetch(`${BASE}/api/product-photos/${encodeURIComponent(productId)}`, {
    method: "POST",
    body: form,
    headers,
    redirect: "manual",
  });
};

/**
 * Announces a 20 MB upload but sends only a few bytes, then waits. A server
 * that answers is refusing on the declared size, before reading the body.
 */
function oversizedUpload(productId, cookie) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE}/api/product-photos/${encodeURIComponent(productId)}`);
    const client = url.protocol === "https:" ? https : http;
    let settled = false;
    const request = client.request(
      url,
      {
        method: "POST",
        headers: {
          cookie,
          "content-type": "multipart/form-data; boundary=x",
          "content-length": String(20 * 1024 * 1024),
        },
      },
      (response) => {
        settled = true;
        response.resume();
        resolve(response.statusCode);
        request.destroy();
      },
    );
    request.setTimeout(10_000, () => {
      if (!settled) reject(new Error("no answer: the server waited for the whole body"));
      request.destroy();
    });
    request.on("error", (error) => {
      if (!settled) reject(error);
    });
    request.write("--x" + String.fromCharCode(13, 10));
  });
}

const CRLF = String.fromCharCode(13, 10);
// As long as a browser's: Node's form parser refuses very short boundaries.
const BOUNDARY = "----shaymaas-test-boundary-5d8f2a";

/** A multipart body with one file in the "photo" field, as a browser sends it. */
function multipartBody(fileBytes, name = "test.jpg") {
  const head = `--${BOUNDARY}${CRLF}Content-Disposition: form-data; name="photo"; filename="${name}"${CRLF}Content-Type: image/jpeg${CRLF}${CRLF}`;
  return Buffer.concat([Buffer.from(head), Buffer.from(fileBytes), Buffer.from(`${CRLF}--${BOUNDARY}--${CRLF}`)]);
}

/**
 * Sends an upload in chunks with no declared size, as a proxy may pass one
 * on. Resolves to the status code (or "reset" if the server hung up instead)
 * and how much of the body had gone out by then.
 */
function chunkedUpload(productId, cookie, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE}/api/product-photos/${encodeURIComponent(productId)}`);
    const client = url.protocol === "https:" ? https : http;
    let sent = 0;
    let settled = false;
    const finish = (status) => {
      if (settled) return;
      settled = true;
      resolve({ status, sent });
    };
    const request = client.request(
      url,
      {
        method: "POST",
        headers: { cookie, "content-type": `multipart/form-data; boundary=${BOUNDARY}`, "transfer-encoding": "chunked" },
      },
      (response) => {
        response.resume();
        finish(response.statusCode);
      },
    );
    request.setTimeout(30_000, () => {
      if (!settled) reject(new Error("no answer"));
      request.destroy();
    });
    request.on("error", () => finish("reset"));

    const CHUNK = 64 * 1024;
    (async () => {
      for (let offset = 0; offset < body.length && !settled; offset += CHUNK) {
        const piece = body.subarray(offset, offset + CHUNK);
        const flowing = request.write(piece);
        sent += piece.length;
        if (!flowing) {
          await new Promise((resume) => {
            const go = () => {
              request.off("drain", go);
              request.off("close", go);
              resume();
            };
            request.once("drain", go);
            request.once("close", go);
          });
        }
      }
      if (!settled) request.end();
    })();
  });
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() ?? [];
  const found = raw.find((c) => c.startsWith("shaymaas_admin="));
  return found ? found.split(";")[0] : null;
}

// --- unauthenticated access ------------------------------------------------
for (const path of [
  "/admin",
  "/admin?tab=new",
  "/admin/settings",
  "/admin/products",
  "/admin/products/new",
]) {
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

const noAuthUpload = await uploadPhoto("any-loaf");
check("Photo upload returns 401 when signed out", noAuthUpload.status === 401, String(noAuthUpload.status));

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

for (const path of ["/admin/products", "/admin/products/new", "/admin/settings"]) {
  const r = await fetch(`${BASE}${path}`, {
    headers: { cookie: "shaymaas_admin=totally-made-up-token" },
    redirect: "manual",
  });
  const location = r.headers.get("location") ?? "";
  check(
    `Forged cookie does not open ${path}`,
    r.status >= 300 && r.status < 400 && location.includes("/admin/login"),
    `${r.status} -> ${location}`,
  );
}

// The upload route is outside the middleware on purpose, and checks the
// session itself.
const forgedUpload = await uploadPhoto("any-loaf", { headers: { cookie: "shaymaas_admin=totally-made-up-token" } });
check("Forged cookie cannot upload a photo", forgedUpload.status === 401, String(forgedUpload.status));

// --- uploaded photos -------------------------------------------------------
// Public (they're the product photos), but only by exact random id.
for (const [label, id] of [
  ["malformed id", "..%2F..%2Fetc%2Fpasswd"],
  ["too short", "abc"],
  ["well-formed but unknown", "AbCdEfGhIjKlMnOpQrStUv"],
]) {
  const r = await fetch(`${BASE}/media/${id}`, { redirect: "manual" });
  check(
    `GET /media (${label}) is a plain 404`,
    r.status === 404 && !(r.headers.get("content-type") ?? "").startsWith("image/"),
    `${r.status} ${r.headers.get("content-type")}`,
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

const productsPage = await fetch(`${BASE}/admin/products`, { headers: { cookie }, redirect: "manual" });
const productsHtml = await productsPage.text();
check(
  "Products page loads with a valid session",
  productsPage.status === 200 && productsHtml.includes("Add a loaf"),
  String(productsPage.status),
);

// Photo upload refusals. None of these may store anything, so this suite
// stays safe to run against a live site.
const loafId = productsHtml.match(/href="\/admin\/products\/(?!new")([^"/?]+)"/)?.[1];
if (!loafId) {
  check("Found a loaf to try photo uploads against", false, "no product links on /admin/products");
} else {
  const crossSite = await uploadPhoto(loafId, { headers: { cookie, origin: "https://evil.example" } });
  check("Photo upload from another website is refused", crossSite.status === 403, String(crossSite.status));

  const notAPhoto = await uploadPhoto(loafId, {
    bytes: new TextEncoder().encode("just some text, not a photo"),
    name: "notes.jpg",
    headers: { cookie },
  });
  const notAPhotoBody = await notAPhoto.json().catch(() => ({}));
  check(
    "A file that isn't a photo is refused with a message the baker can act on",
    notAPhoto.status === 422 && /JPEG, PNG or WebP/.test(notAPhotoBody.error ?? ""),
    `${notAPhoto.status} ${JSON.stringify(notAPhotoBody)}`,
  );

  const unknownLoaf = await uploadPhoto("no-such-loaf", { headers: { cookie } });
  check("Uploading to a loaf that doesn't exist is a 404", unknownLoaf.status === 404, String(unknownLoaf.status));

  const oversized = await oversizedUpload(loafId, cookie).catch((error) => error.message);
  check("An oversized upload is refused before it's read", oversized === 413, String(oversized));

  const fetchMetadata = await uploadPhoto(loafId, { headers: { cookie, "sec-fetch-site": "cross-site" } });
  check(
    "An upload the browser marks as cross-site is refused",
    fetchMetadata.status === 403,
    String(fetchMetadata.status),
  );

  const notAForm = await fetch(`${BASE}/api/product-photos/${encodeURIComponent(loafId)}`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ photo: "not really" }),
  });
  check("An upload that isn't a form is refused", notAForm.status === 415, String(notAForm.status));

  // Without a declared size, the body is still read, up to the limit.
  const smallChunked = await chunkedUpload(
    loafId,
    cookie,
    multipartBody(new TextEncoder().encode("just some text, not a photo"), "notes.jpg"),
  ).catch((error) => ({ status: error.message, sent: 0 }));
  check(
    "An upload sent in chunks, with no declared size, is still read and checked",
    smallChunked.status === 422,
    JSON.stringify(smallChunked),
  );

  const hugeBody = multipartBody(new Uint8Array(32 * 1024 * 1024));
  const hugeChunked = await chunkedUpload(loafId, cookie, hugeBody).catch((error) => ({ status: error.message, sent: 0 }));
  check(
    "An oversized upload with no declared size is cut off at the limit, not read to the end",
    (hugeChunked.status === 413 || hugeChunked.status === "reset") && hugeChunked.sent < hugeBody.length,
    `${JSON.stringify(hugeChunked)} of ${hugeBody.length}`,
  );
}

const newProductPage = await fetch(`${BASE}/admin/products/new`, { headers: { cookie }, redirect: "manual" });
check("Add-a-loaf page loads with a valid session", newProductPage.status === 200, String(newProductPage.status));

const missingProduct = await fetch(`${BASE}/admin/products/no-such-loaf`, {
  headers: { cookie },
  redirect: "manual",
});
check("Editing a loaf that doesn't exist is a 404", missingProduct.status === 404, String(missingProduct.status));

// --- deleting a loaf --------------------------------------------------------
// Like every Server Action, deleting is a public endpoint, so the action has
// to check the session itself. The refusals aim at a made-up loaf: even if
// one got through, nothing real would be deleted.
const deleteId = loafId
  ? await findActionId(BASE, `/admin/products/${encodeURIComponent(loafId)}`, "deleteProduct", { cookie })
  : null;
const deleteLoaf = (args, options) =>
  callAction(BASE, { id: deleteId, args, path: "/admin/products/no-such-loaf", ...options });
const shown = (response) => `${response.status} -> ${redirectTarget(response)}`;

if (!deleteId) {
  check("Found the delete-a-loaf action on the edit page", false, "no deleteProduct in the page's scripts");
} else {
  const signedOut = await deleteLoaf(["no-such-loaf"]);
  check(
    "Deleting a loaf is refused when signed out",
    redirectTarget(signedOut)?.includes("/admin/login") ?? false,
    shown(signedOut),
  );

  // Sent to a public page, outside the middleware's gate. A loaf that's gone
  // counts as deleted, so a delete that went through would go to the list.
  const viaPublicPage = await deleteLoaf(["no-such-loaf"], { path: "/" });
  check(
    "A signed-out delete sent to a public page doesn't go through either",
    !(redirectTarget(viaPublicPage) ?? "").startsWith("/admin/products"),
    shown(viaPublicPage),
  );

  // The middleware only checks that a cookie exists, so this one reaches the
  // action, whose own check has to refuse it.
  const forged = await deleteLoaf(["no-such-loaf"], { cookie: "shaymaas_admin=totally-made-up-token" });
  check(
    "Deleting a loaf is refused with a forged cookie, by the action itself",
    redirectTarget(forged)?.startsWith("/admin/login") ?? false,
    shown(forged),
  );

  const malformed = await deleteLoaf([{ id: "no-such-loaf" }], { cookie });
  const malformedText = await malformed.text();
  check(
    "A delete that doesn't name a loaf is refused",
    malformed.status === 200 && !redirectTarget(malformed) && /reload the page/.test(malformedText),
    `${shown(malformed)} ${malformedText.slice(-160)}`,
  );

  // Deleted already, e.g. from another tab: the loaf is gone either way.
  const gone = await deleteLoaf(["no-such-loaf"], { cookie });
  check(
    "Deleting a loaf that's already gone goes back to the product list",
    redirectTarget(gone) === "/admin/products?deleted=1",
    shown(gone),
  );

  // A loaf that's been ordered stays: its orders show its name and size from it.
  const loafIds = [...productsHtml.matchAll(/href="\/admin\/products\/(?!new")([^"/?]+)"/g)].map((m) => m[1]);
  let orderedLoaf = null;
  for (const id of loafIds) {
    const page = await fetch(`${BASE}/admin/products/${id}`, { headers: { cookie } }).then((r) => r.text());
    if (/so it can(?:'|&#x27;)t be deleted/.test(page)) {
      orderedLoaf = id;
      break;
    }
  }
  if (!orderedLoaf) {
    skip("A loaf that's been ordered can't be deleted", "no loaf here has orders yet (test:api places some)");
  } else {
    const refused = await deleteLoaf([orderedLoaf], { cookie, path: `/admin/products/${orderedLoaf}` });
    const refusedText = await refused.text();
    const stillThere = await fetch(`${BASE}/admin/products/${orderedLoaf}`, { headers: { cookie }, redirect: "manual" });
    check(
      "A loaf that's been ordered can't be deleted, and the page says why",
      !redirectTarget(refused) && /can't be deleted/.test(refusedText) && stillThere.status === 200,
      `${shown(refused)}, then ${stillThere.status}`,
    );
  }
}

// Deleting for real: a hidden throwaway loaf with one photo, deleted again.
// Opt-in, and only against a server (and, where this shell names one, a
// database) on this machine, so by default the suite stores nothing anywhere.
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const hostOf = (address) => {
  try {
    return new URL(address).hostname;
  } catch {
    return null;
  }
};

function whyNoWrites() {
  if (process.env.ALLOW_WRITES !== "1") return "set ALLOW_WRITES=1 to run it: it adds a test loaf, then deletes it";
  if (!LOCAL_HOSTS.has(new URL(BASE).hostname)) return "only against a server on this machine";
  const database = process.env.DATABASE_URL;
  if (database && !LOCAL_HOSTS.has(hostOf(database))) return "DATABASE_URL isn't a database on this machine";
  return deleteId ? null : "delete action not found";
}

const noWrites = whyNoWrites();
if (noWrites) {
  skip("Deleting a loaf removes it and its photos", noWrites);
} else {
  const saveId = await findActionId(BASE, "/admin/products/new", "saveProduct", { cookie });
  const fields = new FormData();
  for (const [field, value] of Object.entries({
    nameEn: `Test Loaf ${RUN}-${Date.now()}`,
    nameAr: "رغيف تجربة",
    largePrice: "100",
    largeOnSale: "on",
  })) {
    fields.set(field, value);
  }
  const added = await callAction(BASE, {
    id: saveId,
    args: [{ status: "idle", errors: {} }, fields],
    path: "/admin/products/new",
    cookie,
  });
  const testLoaf = redirectTarget(added)?.match(/^\/admin\/products\/([^/?]+)\?added=1$/)?.[1];
  check("Added a hidden test loaf to delete", Boolean(testLoaf), shown(added));

  if (testLoaf) {
    const deleteTestLoaf = () => deleteLoaf([testLoaf], { cookie, path: `/admin/products/${testLoaf}` });
    let removed = false;
    try {
      const photo = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#c98b5a" } })
        .jpeg()
        .toBuffer();
      const uploaded = await uploadPhoto(testLoaf, { bytes: photo, headers: { cookie } });
      const editHtml = await fetch(`${BASE}/admin/products/${testLoaf}`, { headers: { cookie } }).then((r) => r.text());
      const mediaId = editHtml.match(/%2Fmedia%2F([\w-]+)/)?.[1];
      const mediaBefore = mediaId ? (await fetch(`${BASE}/media/${mediaId}`)).status : "no photo on the page";
      check("The test loaf has a stored photo", uploaded.status === 200 && mediaBefore === 200, `${uploaded.status}, ${mediaBefore}`);

      const deleted = await deleteTestLoaf();
      removed = redirectTarget(deleted) === "/admin/products?deleted=1";
      check("Deleting a loaf nobody has ordered works, and goes back to the product list", removed, shown(deleted));

      const pageAfter = await fetch(`${BASE}/admin/products/${testLoaf}`, { headers: { cookie }, redirect: "manual" });
      const mediaAfter = mediaId ? (await fetch(`${BASE}/media/${mediaId}`)).status : "no photo";
      check(
        "The deleted loaf and its stored photo are gone",
        pageAfter.status === 404 && mediaAfter === 404,
        `${pageAfter.status}, ${mediaAfter}`,
      );
    } finally {
      // Don't leave the test loaf behind if something above went wrong.
      if (!removed) await deleteTestLoaf().catch(() => null);
    }
  }
}

const settingsPage = await fetch(`${BASE}/admin/settings`, { headers: { cookie }, redirect: "manual" });
const settingsHtml = await settingsPage.text();
check(
  "Settings page has the social media section",
  settingsPage.status === 200 && settingsHtml.includes("Social media") && settingsHtml.includes("tiktokHandle"),
  String(settingsPage.status),
);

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
