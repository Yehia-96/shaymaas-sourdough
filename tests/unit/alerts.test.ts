import { test } from "node:test";
import assert from "node:assert/strict";
import {
  busyAlert,
  createAlertGate,
  customRequestAlert,
  deviceLabel,
  isPushServiceUrl,
  isSubscriptionGone,
  orderAlert,
  pushSubscriptionInput,
  sortDeliveries,
} from "../../src/lib/alerts";

// --- what an alert says ---------------------------------------------------

test("an order alert names the customer, the total and the day, and opens the order", () => {
  const alert = orderAlert({
    id: "ck123",
    orderNumber: 1225,
    customerName: "Nour Abdelrahman",
    totalEgp: 480,
    wantedDate: new Date("2026-12-13T00:00:00.000Z"),
    items: [{ quantity: 2, name: "Classic Sourdough", size: "large" }],
  });
  assert.deepEqual(alert, {
    title: "New order #1225",
    body: "Nour Abdelrahman · 480 EGP · for Sun 13 Dec\n2× Classic Sourdough (large)",
    url: "/admin/orders/ck123",
    tag: "order-1225",
  });
});

test("a custom request alert names the customer, the occasion and the day, and opens the request", () => {
  const alert = customRequestAlert({
    id: "ck456",
    requestNumber: 5137,
    name: "Omar",
    occasion: "birthday",
    dateNeeded: new Date("2026-12-20T00:00:00.000Z"),
  });
  assert.deepEqual(alert, {
    title: "New custom request #5137",
    body: "Omar · birthday · for Sun 20 Dec",
    url: "/admin/custom/ck456",
    tag: "custom-5137",
  });
});

// --- which devices can sign up ---------------------------------------------

const KEYS = { p256dh: "B".padEnd(87, "x"), auth: "a".padEnd(22, "b") };

test("the browsers' own push services are accepted", () => {
  for (const url of [
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://fcm.googleapis.com/wp/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QGx3",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ]) {
    assert.equal(isPushServiceUrl(url), true, url);
  }
});

test("any other address is refused, so the server can't be pointed somewhere else", () => {
  for (const url of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/fcm/send/abc",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com",
    "https://127.0.0.1/push",
    "https://localhost/push",
    "https://user:pass@web.push.apple.com/x",
    "https://notify.windows.com.evil.example/x",
    "javascript:alert(1)",
    "not a url",
  ]) {
    assert.equal(isPushServiceUrl(url), false, url);
  }
});

test("a subscription from the browser is checked before it's saved", () => {
  const ok = pushSubscriptionInput.safeParse({ endpoint: "https://web.push.apple.com/QGx3", expirationTime: null, keys: KEYS });
  assert.equal(ok.success, true);

  for (const bad of [
    { endpoint: "https://evil.example/x", keys: KEYS },
    { endpoint: "https://web.push.apple.com/QGx3", keys: { ...KEYS, auth: "short" } },
    { endpoint: "https://web.push.apple.com/QGx3", keys: { ...KEYS, p256dh: "not base64!".padEnd(87, "x") } },
    { endpoint: `https://web.push.apple.com/${"x".repeat(2000)}`, keys: KEYS },
    { endpoint: "https://web.push.apple.com/QGx3" },
  ]) {
    assert.equal(pushSubscriptionInput.safeParse(bad).success, false, JSON.stringify(bad).slice(0, 80));
  }
});

test("a device is named from its browser, for the list of devices", () => {
  const iphoneApp =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const windowsChrome =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const windowsEdge = `${windowsChrome} Edg/131.0.0.0`;
  const android =
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const macSafari =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";

  assert.equal(deviceLabel(iphoneApp), "iPhone");
  assert.equal(deviceLabel(windowsChrome), "Windows · Chrome");
  assert.equal(deviceLabel(windowsEdge), "Windows · Edge");
  assert.equal(deviceLabel(android), "Android · Chrome");
  assert.equal(deviceLabel(macSafari), "Mac · Safari");
  assert.equal(deviceLabel(firefox), "Windows · Firefox");
  assert.equal(deviceLabel(""), "A device");
});

test("a subscription the push service no longer knows is recognised, so it can be removed", () => {
  assert.equal(isSubscriptionGone({ statusCode: 410 }), true);
  assert.equal(isSubscriptionGone({ statusCode: 404 }), true);
  assert.equal(isSubscriptionGone({ statusCode: 500 }), false);
  assert.equal(isSubscriptionGone(new Error("timeout")), false);
  assert.equal(isSubscriptionGone(null), false);
});

// --- a burst of orders --------------------------------------------------------

test("a burst of orders sends alerts up to a limit, then one summary, then waits", () => {
  let now = 0;
  const gate = createAlertGate({ limit: 3, windowMs: 1000 }, () => now);
  assert.deepEqual([gate.admit(), gate.admit(), gate.admit()], ["send", "send", "send"]);
  assert.equal(gate.admit(), "summarize");
  assert.equal(gate.admit(), "skip");
  now = 999;
  assert.equal(gate.admit(), "skip");
  // The first alerts are now out of the window: alerts start again.
  now = 1000;
  assert.deepEqual([gate.admit(), gate.admit(), gate.admit()], ["send", "send", "send"]);
  // Still busy: at most one summary per window.
  assert.equal(gate.admit(), "summarize");
  assert.equal(gate.admit(), "skip");
});

test("the summary sends the baker to the dashboard, and replaces an earlier one", () => {
  const alert = busyAlert();
  assert.equal(alert.url, "/admin");
  assert.equal(alert.tag, "many-orders");
  assert.match(alert.body, /dashboard/);
});

// --- after sending ------------------------------------------------------------

test("a device its push service has forgotten is marked for removal; other failures are only logged", () => {
  const devices = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }];
  const results: PromiseSettledResult<unknown>[] = [
    { status: "fulfilled", value: {} },
    { status: "rejected", reason: { statusCode: 410 } },
    { status: "rejected", reason: { statusCode: 500 } },
    { status: "rejected", reason: new Error("socket hang up") },
    { status: "rejected", reason: { statusCode: 404 } },
  ];
  const sorted = sortDeliveries(devices, results);
  assert.equal(sorted.sent, 1);
  assert.deepEqual(sorted.gone, ["b", "e"]);
  assert.deepEqual(
    sorted.failed.map(({ device }) => device.id),
    ["c", "d"],
  );
});
