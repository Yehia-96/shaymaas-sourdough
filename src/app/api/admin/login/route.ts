import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword, hashPassword } from "@/lib/password";
import { createSession, pruneExpiredSessions } from "@/lib/auth";
import { peekRateLimit, recordFailure, clearRateLimit, clientIp } from "@/lib/rate-limit";
import { fieldErrors } from "@/lib/validation";

export const dynamic = "force-dynamic";

const loginInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

/**
 * A hash of a value nobody knows, computed once at module load. When the email
 * doesn't exist we verify against this instead of returning early, so a missing
 * account costs the same time as a wrong password and can't be distinguished.
 */
const DECOY_HASH = hashPassword(process.env.LOGIN_DECOY_SECRET ?? "not-a-real-password");

/**
 * Failed attempts only, per the note in rate-limit.ts. Tight compared with the
 * public forms — nobody legitimate fails this ten times in a quarter of an
 * hour, and unlike the order form there's no CGNAT problem here because only
 * the baker ever uses it.
 */
const PER_IP = { limit: 10, windowMs: 15 * 60 * 1000 };
const PER_ACCOUNT = { limit: 5, windowMs: 15 * 60 * 1000 };

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const ipKey = `login:ip:${ip}`;

  const ipLimit = peekRateLimit(ipKey, PER_IP.limit);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in a few minutes." },
      { status: 429, headers: { "retry-after": String(ipLimit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  const parsed = loginInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check the form", fields: fieldErrors(parsed.error) },
      { status: 422 },
    );
  }

  const { email, password } = parsed.data;

  // Also limit per account, so spreading attempts across many IPs doesn't buy
  // an attacker unlimited guesses at one mailbox.
  const accountKey = `login:account:${email}`;
  const accountLimit = peekRateLimit(accountKey, PER_ACCOUNT.limit);
  if (!accountLimit.ok) {
    return NextResponse.json(
      { error: "Too many attempts for this account. Try again in a few minutes." },
      { status: 429, headers: { "retry-after": String(accountLimit.retryAfterSeconds) } },
    );
  }

  const admin = await db.adminUser.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });

  const ok = admin
    ? verifyPassword(password, admin.passwordHash)
    : (verifyPassword(password, DECOY_HASH), false);

  if (!ok || !admin) {
    recordFailure(ipKey, PER_IP.windowMs);
    recordFailure(accountKey, PER_ACCOUNT.windowMs);
    // One message for both causes — never confirm whether an email exists.
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  // Proving you know the password clears the lockout counters.
  clearRateLimit(ipKey);
  clearRateLimit(accountKey);

  await pruneExpiredSessions();
  await createSession(admin.id);
  await db.adminUser.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });

  return NextResponse.json({ ok: true });
}
