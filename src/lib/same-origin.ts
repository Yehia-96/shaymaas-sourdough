/**
 * Whether a request came from the site's own pages, for admin endpoints that
 * aren't Server Actions (those get this check from Next.js itself).
 *
 * The admin cookie is SameSite=Lax, so browsers already leave it off requests
 * other websites send; this refuses them outright as well. Matches Next's own
 * rule: the Origin header has to name the host the browser asked for, which
 * behind Render's proxy arrives as X-Forwarded-Host. A request with no Origin
 * passes, since browsers always send one on a cross-site POST.
 *
 * Modern browsers also say outright where a request came from
 * (Sec-Fetch-Site); when they do, only the site itself is accepted.
 */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return false;

  const origin = headers.get("origin");
  if (origin === null) return true;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    // Includes "null", sent by sandboxed frames and some redirects.
    return false;
  }

  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return originHost === forwardedHost || originHost === headers.get("host");
}
