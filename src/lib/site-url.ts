/**
 * The site's public base URL.
 *
 * Deliberately not `process.env.NEXT_PUBLIC_SITE_URL ?? fallback`. Hosting
 * platforms set declared-but-unfilled variables to the *empty string*, not to
 * undefined, and `??` only catches null and undefined — so the empty string
 * went straight through into `new URL("")` and failed the production build
 * with `TypeError: Invalid URL`.
 *
 * Anything blank, whitespace-only, or not a valid absolute URL falls back.
 * A wrong-but-valid base costs some SEO metadata; an invalid one costs the
 * whole build.
 */
const FALLBACK = "http://localhost:3000";

function resolve(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return FALLBACK;

  try {
    // Rejects "example.com" and other things that aren't absolute URLs.
    return new URL(raw).origin;
  } catch {
    console.warn(`NEXT_PUBLIC_SITE_URL is not a valid URL (${JSON.stringify(raw)}); using ${FALLBACK}`);
    return FALLBACK;
  }
}

export const SITE_URL = resolve();
