/**
 * The InstaPay payment link from Settings, which goes into the WhatsApp
 * message asking a customer to pay. It's a link customers tap, so only a
 * plain https web address is accepted.
 */

export type ParsedLink = { ok: true; value: string } | { ok: false; message: string };

const MAX_LINK_LENGTH = 300;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Blank clears the link. A link pasted without "https://" gets it added. */
export function parseInstapayLink(input: string): ParsedLink {
  const value = input.trim();
  if (!value) return { ok: true, value: "" };
  if (value.length > MAX_LINK_LENGTH) return { ok: false, message: "That link is too long." };
  if (/\s/.test(value)) return { ok: false, message: "A link can't have spaces in it." };

  let url: URL;
  try {
    url = new URL(HAS_SCHEME.test(value) ? value : `https://${value}`);
  } catch {
    return { ok: false, message: "That doesn't look like a link. Copy it from the InstaPay app." };
  }
  if (url.protocol !== "https:") {
    return { ok: false, message: "Use the link that starts with https://, from the InstaPay app." };
  }
  if (!url.hostname.includes(".") || url.username || url.password) {
    return { ok: false, message: "That doesn't look like a link. Copy it from the InstaPay app." };
  }
  return { ok: true, value: url.href };
}
