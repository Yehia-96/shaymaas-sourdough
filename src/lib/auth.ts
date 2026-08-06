import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

/**
 * Admin sessions.
 *
 * The cookie holds an opaque random token; the database stores only its
 * SHA-256. A plain hash (not scrypt) is right here — the token already has 256
 * bits of entropy, so there's nothing to brute-force, and login needs to stay
 * fast.
 *
 * `server-only` makes importing this from a client component a build error
 * rather than a leak.
 */

const COOKIE = "shaymaas_admin";

/**
 * Seven days. Shorter would mean Shaymaa re-authenticating constantly for a
 * dashboard she checks daily, which pushes people toward weaker passwords.
 * Logout revokes immediately, which matters more here than a short window.
 */
const SESSION_DAYS = 7;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(adminUserId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

  await db.session.create({
    data: { tokenHash: hashToken(token), adminUserId, expiresAt },
  });

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Lax rather than strict so following a link back into the dashboard
    // doesn't silently appear logged out.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export type AdminUser = {
  id: string;
  email: string;
  displayName: string;
  role: "owner" | "staff";
};

/**
 * The signed-in admin, or null. `cache` dedupes it across a render pass —
 * the layout, the page and each action would otherwise each hit the database.
 */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      admin: { select: { id: true, email: true, displayName: true, role: true } },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;

  return session.admin;
});

/**
 * Use at the top of every admin page and action. The middleware only checks
 * that a cookie exists — it runs on the edge and can't reach the database — so
 * this is the actual authorisation check, not a convenience.
 */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;

  if (token) {
    // deleteMany, not delete: an unknown token must not throw.
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(COOKIE);
}

/** Housekeeping for expired rows; cheap enough to run on login. */
export async function pruneExpiredSessions(): Promise<void> {
  await db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}
