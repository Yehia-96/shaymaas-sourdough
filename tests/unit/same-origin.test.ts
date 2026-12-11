import { test } from "node:test";
import assert from "node:assert/strict";
import { isSameOrigin } from "../../src/lib/same-origin";

const request = (headers: Record<string, string>) => new Headers(headers);

test("a request from the site's own pages is accepted", () => {
  assert.equal(isSameOrigin(request({ origin: "https://shaymaas.example", host: "shaymaas.example" })), true);
  assert.equal(isSameOrigin(request({ origin: "http://localhost:3000", host: "localhost:3000" })), true);
});

test("behind the host's proxy, the forwarded host is what the browser saw", () => {
  const headers = request({
    origin: "https://shaymaas.example",
    host: "10.0.0.7:10000",
    "x-forwarded-host": "shaymaas.example, internal.proxy",
  });
  assert.equal(isSameOrigin(headers), true);
});

test("a request sent from another website is refused", () => {
  assert.equal(isSameOrigin(request({ origin: "https://evil.example", host: "shaymaas.example" })), false);
  assert.equal(isSameOrigin(request({ origin: "http://localhost:4000", host: "localhost:3000" })), false);
  assert.equal(
    isSameOrigin(request({ origin: "https://evil.example", host: "shaymaas.example", "x-forwarded-host": "shaymaas.example" })),
    false,
  );
});

test("an opaque or malformed origin is refused", () => {
  assert.equal(isSameOrigin(request({ origin: "null", host: "shaymaas.example" })), false);
  assert.equal(isSameOrigin(request({ origin: "not a url", host: "shaymaas.example" })), false);
});

test("no Origin header is accepted: browsers always send one across sites", () => {
  assert.equal(isSameOrigin(request({ host: "shaymaas.example" })), true);
});

test("the browser's own word on where a request came from is believed too", () => {
  const ours = { origin: "https://shaymaas.example", host: "shaymaas.example" };
  assert.equal(isSameOrigin(request({ ...ours, "sec-fetch-site": "same-origin" })), true);
  assert.equal(isSameOrigin(request({ ...ours, "sec-fetch-site": "cross-site" })), false);
  assert.equal(isSameOrigin(request({ ...ours, "sec-fetch-site": "same-site" })), false);
  assert.equal(isSameOrigin(request({ host: "shaymaas.example", "sec-fetch-site": "cross-site" })), false);
});
