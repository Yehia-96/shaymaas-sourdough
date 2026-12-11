/**
 * Calling Server Actions over HTTP, the way the page does, so tests can check
 * what an action does with requests that don't come from the page.
 *
 * A Server Action is a public POST endpoint: its id is in the page's
 * JavaScript, and anyone can send it any arguments, signed in or not, to any
 * URL on the site.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// React's own encoder, so the arguments arrive exactly as a browser sends them.
const { encodeReply } = require("next/dist/compiled/react-server-dom-webpack/client.edge");

/**
 * The id of the Server Action called `name` on a page, read from the page's
 * JavaScript (a production build keeps the name next to the id). Null if
 * none of its scripts mention it.
 */
export async function findActionId(base, path, name, headers = {}) {
  const html = await fetch(`${base}${path}`, { headers }).then((r) => r.text());
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g)].map((m) => m[1]);
  const pattern = new RegExp(`"([0-9a-f]{40,})"[^"]*"${name}"\\)`);
  for (const src of scripts) {
    const js = await fetch(new URL(src, base)).then((r) => r.text());
    const id = js.match(pattern)?.[1];
    if (id) return id;
  }
  return null;
}

/** Calls a Server Action as the page would. Redirects are not followed. */
export async function callAction(base, { id, args, path = "/", cookie }) {
  const body = await encodeReply(args);
  return fetch(`${base}${path}`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "next-action": id,
      accept: "text/x-component",
      origin: new URL(base).origin,
      ...(typeof body === "string" ? { "content-type": "text/plain;charset=UTF-8" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body,
  });
}

/**
 * Where a response sends the browser next: the redirect an action asked for,
 * or a plain HTTP redirect (the admin middleware's). Null if neither.
 */
export function redirectTarget(response) {
  const fromAction = response.headers.get("x-action-redirect")?.split(";")[0];
  return fromAction ?? response.headers.get("location");
}
