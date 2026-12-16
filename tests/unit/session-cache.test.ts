import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createSessionCache, isSessionTokenShaped, RECHECK_MS } from "../../src/lib/session-cache";

const HOUR = 3_600_000;

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

test("a session checked against the database is trusted for a while", () => {
  const time = clock();
  const cache = createSessionCache(time.now);
  cache.remember("hash-a", new Date(time.now() + 7 * 24 * HOUR));
  assert.equal(cache.isTrusted("hash-a"), true);
  assert.equal(cache.isTrusted("hash-b"), false);
});

test("it has to be checked again after a while, so a session removed elsewhere stops working", () => {
  const time = clock();
  const cache = createSessionCache(time.now);
  cache.remember("hash-a", new Date(time.now() + 7 * 24 * HOUR));
  time.advance(RECHECK_MS - 1);
  assert.equal(cache.isTrusted("hash-a"), true);
  time.advance(1);
  assert.equal(cache.isTrusted("hash-a"), false);
});

test("an expired session is never trusted", () => {
  const time = clock();
  const cache = createSessionCache(time.now);
  cache.remember("hash-a", new Date(time.now() + 1000));
  time.advance(1000);
  assert.equal(cache.isTrusted("hash-a"), false);
});

test("signing out forgets the session at once", () => {
  const time = clock();
  const cache = createSessionCache(time.now);
  cache.remember("hash-a", new Date(time.now() + HOUR * 24));
  cache.forget("hash-a");
  assert.equal(cache.isTrusted("hash-a"), false);
});

test("stale entries are cleared out as new ones are added", () => {
  const time = clock();
  const cache = createSessionCache(time.now);
  cache.remember("old", new Date(time.now() + HOUR * 24));
  time.advance(RECHECK_MS);
  cache.remember("new", new Date(time.now() + HOUR * 24));
  assert.equal(cache.size(), 1);
});

test("only a cookie shaped like a real session token is looked up", () => {
  // As made by createSession in src/lib/auth.ts.
  assert.equal(isSessionTokenShaped(randomBytes(32).toString("base64url")), true);
  const junk = ["", "x", "' OR 1=1 --", "a".repeat(400), "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}=`, `${"a".repeat(42)}+`];
  for (const value of junk) assert.equal(isSessionTokenShaped(value), false, JSON.stringify(value));
});
