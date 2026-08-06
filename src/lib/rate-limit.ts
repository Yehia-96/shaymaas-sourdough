/**
 * Fixed-window rate limiter, in process memory.
 *
 * Adequate for a single instance, which is what this shop will run on. If the
 * app is ever scaled past one container, swap this for Upstash/Redis — the
 * signature is deliberately small so only this file changes.
 */

type Window = { count: number; resetAt: number };

const windows = new Map<string, Window>();
let lastSweep = 0;

/** Drop expired windows occasionally so the map can't grow without bound. */
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
}

/**
 * Per-IP submission limits.
 *
 * Deliberately loose. Egyptian mobile carriers put large numbers of subscribers
 * behind a handful of CGNAT addresses, so "one IP" can be thousands of real
 * customers — a tight limit here silently blocks genuine orders, which for a
 * shop this size costs more than a bit of junk in the dashboard does.
 *
 * The honeypot and the duplicate-submission check are the real spam defences;
 * this exists to stop a naive flood, nothing more. If junk does start arriving,
 * tighten these before adding a CAPTCHA.
 */
export const LIMITS = {
  orders: { limit: 20, windowMs: 10 * 60 * 1000 },
  customRequests: { limit: 10, windowMs: 10 * 60 * 1000 },
  contact: { limit: 10, windowMs: 10 * 60 * 1000 },
} as const;

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * Login uses a different shape from the public forms: only *failures* count
 * toward the limit, and a success clears the counter.
 *
 * Counting every attempt would lock a legitimate person out for signing in a
 * few times in an afternoon — across a laptop and a phone, say — which is both
 * useless against an attacker (who only ever fails) and actively harmful,
 * since lockouts push people toward simpler passwords.
 */
export function peekRateLimit(key: string, limit: number): RateLimitResult {
  const existing = windows.get(key);
  const now = Date.now();
  if (!existing || existing.resetAt <= now) return { ok: true };
  if (existing.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }
  return { ok: true };
}

export function recordFailure(key: string, windowMs: number): void {
  const now = Date.now();
  const existing = windows.get(key);
  if (!existing || existing.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  existing.count += 1;
}

export function clearRateLimit(key: string): void {
  windows.delete(key);
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);

  const existing = windows.get(key);
  if (!existing || existing.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  if (existing.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }

  existing.count += 1;
  return { ok: true };
}

/**
 * Caller IP. Behind Vercel/Cloudflare/a reverse proxy the socket address is the
 * proxy's, so prefer the forwarded headers those set.
 *
 * Note: `x-forwarded-for` is trivially spoofed if the app is ever exposed
 * directly. Keep it behind a proxy that overwrites the header.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? headers.get("cf-connecting-ip") ?? "unknown";
}
