import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

/**
 * The admin's service worker (public/admin-sw.js), run in a stand-in for the
 * browser's worker scope: what it shows for an alert, and which page a tapped
 * alert opens. Whatever an alert says, only this site's admin pages open.
 */

const SOURCE = readFileSync(path.join(process.cwd(), "public/admin-sw.js"), "utf8");
const ORIGIN = "https://shaymaas.example";

type Handler = (event: unknown) => void;
type WindowStub = { url: string; focus: () => Promise<void>; navigate: (url: string) => Promise<void> };

function loadWorker(windows: WindowStub[] = []) {
  const handlers: Record<string, Handler> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler;
    },
    skipWaiting: () => Promise.resolve(),
    registration: {
      showNotification: (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: () => Promise.resolve(windows),
      openWindow: (url: string) => {
        opened.push(url);
        return Promise.resolve(null);
      },
    },
  };
  vm.runInNewContext(SOURCE, { self, URL });

  async function fire(type: string, event: Record<string, unknown>) {
    const pending: Promise<unknown>[] = [];
    handlers[type]({ ...event, waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
  }

  return {
    shown,
    opened,
    push: (data: unknown) => fire("push", { data }),
    tap: (url: unknown) => fire("notificationclick", { notification: { data: { url }, close: () => undefined } }),
  };
}

const json = (value: unknown) => ({ json: () => value });
// Objects made inside the worker's sandbox have its own prototypes, so read
// the value rather than comparing whole objects.
const urlOf = (alert: { options: Record<string, unknown> }) => (alert.options.data as { url?: unknown } | undefined)?.url;

function adminWindow(url: string, { navigable = true } = {}) {
  const calls: string[] = [];
  const stub: WindowStub = {
    url,
    focus: async () => {
      calls.push("focus");
    },
    navigate: async (to: string) => {
      if (!navigable) throw new TypeError("This client isn't controlled by the worker");
      calls.push(`navigate ${to}`);
    },
  };
  return { stub, calls };
}

test("an alert is shown as sent, and remembers the order it's about", async () => {
  const worker = loadWorker();
  await worker.push(json({ title: "New order #1262", body: "Nour · 360 EGP", url: "/admin/orders/abc", tag: "order-1262" }));
  assert.equal(worker.shown.length, 1);
  assert.equal(worker.shown[0].title, "New order #1262");
  assert.equal(worker.shown[0].options.body, "Nour · 360 EGP");
  assert.equal(worker.shown[0].options.tag, "order-1262");
  assert.equal(urlOf(worker.shown[0]), "/admin/orders/abc");
});

test("an alert can only ever lead to this site's admin pages", async () => {
  for (const url of ["https://evil.example/admin", "//evil.example/admin", "/order", "/administrator", "javascript:alert(1)", 42, null]) {
    const worker = loadWorker();
    await worker.push(json({ title: "x", body: "y", url }));
    assert.equal(urlOf(worker.shown[0]), "/admin", String(url));
  }
});

test("an alert with nothing readable in it still says something came in", async () => {
  for (const data of [null, { json: () => JSON.parse("not json") }, json({ title: 5 })]) {
    const worker = loadWorker();
    await worker.push(data);
    assert.equal(worker.shown[0].title, "Shaymaa's Sourdough");
    assert.match(String(worker.shown[0].options.body), /./);
  }
});

test("tapping an alert brings an open dashboard forward and shows the order there", async () => {
  const dashboard = adminWindow(`${ORIGIN}/admin`);
  const worker = loadWorker([{ url: `${ORIGIN}/`, focus: async () => undefined, navigate: async () => undefined }, dashboard.stub]);
  await worker.tap("/admin/orders/abc");
  assert.deepEqual(dashboard.calls, ["focus", "navigate /admin/orders/abc"]);
  assert.deepEqual(worker.opened, []);
});

test("with no dashboard open, tapping an alert opens the order in a new window", async () => {
  const worker = loadWorker([{ url: `${ORIGIN}/order`, focus: async () => undefined, navigate: async () => undefined }]);
  await worker.tap("/admin/orders/abc");
  assert.deepEqual(worker.opened, ["/admin/orders/abc"]);
});

test("a dashboard window the worker can't steer gets the order in a new window instead", async () => {
  const dashboard = adminWindow(`${ORIGIN}/admin`, { navigable: false });
  const worker = loadWorker([dashboard.stub]);
  await worker.tap("/admin/orders/abc");
  assert.deepEqual(worker.opened, ["/admin/orders/abc"]);
});

test("a tapped alert pointing elsewhere opens the dashboard", async () => {
  const worker = loadWorker();
  await worker.tap("https://evil.example/steal");
  assert.deepEqual(worker.opened, ["/admin"]);
});
