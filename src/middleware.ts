import { NextResponse, type NextRequest } from "next/server";

/**
 * First gate on /admin.
 *
 * This runs on the Edge runtime, so it cannot reach Postgres and therefore
 * cannot tell a valid session from a forged cookie. All it does is bounce
 * requests that carry no cookie at all — a fast path and a tidy redirect, not
 * an authorisation check.
 *
 * The real check is `requireAdmin()` in `src/lib/auth.ts`, which every admin
 * page and action calls. Anyone hand-crafting a cookie gets past here and is
 * stopped there.
 *
 * /api/product-photos (admin photo uploads) is left out of the matcher on
 * purpose: Next reads a request's whole body before any route this covers,
 * and that route checks the session before reading anything. See its notes.
 */

const COOKIE = "shaymaas_admin";

/** Reachable without a session, or the redirect would loop. */
const PUBLIC_ADMIN_PATHS = ["/admin/login", "/api/admin/login", "/api/admin/logout"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_ADMIN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  if (request.cookies.has(COOKIE)) return NextResponse.next();

  // API callers get a status code; humans get the login page.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const login = new URL("/admin/login", request.url);
  // Only ever a path from this app, so it can't be turned into an open redirect.
  if (pathname !== "/admin") login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
