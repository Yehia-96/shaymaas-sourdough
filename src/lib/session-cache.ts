/**
 * Admin sessions recently checked against the database, by the hash of their
 * cookie, so the dashboard's frequent "anything new?" check can tell that
 * the admin is signed in without waking the database each time (see
 * src/lib/pulse.ts).
 *
 * Signing out on this server forgets a session at once. A session removed
 * any other way (straight from the database) stops being trusted within
 * RECHECK_MS, when the next check goes back to the database.
 */

export const RECHECK_MS = 60 * 60 * 1000;

/**
 * Whether a cookie could be a session token at all: 32 random bytes in
 * base64url, as createSession in src/lib/auth.ts makes them. Anything else is
 * turned away without asking the database.
 */
export function isSessionTokenShaped(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

type Entry = { expiresAt: number; checkedAt: number };

export function createSessionCache(now: () => number = Date.now) {
  let entries: ReadonlyMap<string, Entry> = new Map();
  const isFresh = (entry: Entry) => entry.expiresAt > now() && now() - entry.checkedAt < RECHECK_MS;

  return {
    remember(tokenHash: string, expiresAt: Date): void {
      const kept = [...entries].filter(([, entry]) => isFresh(entry));
      entries = new Map([...kept, [tokenHash, { expiresAt: expiresAt.getTime(), checkedAt: now() }]]);
    },
    forget(tokenHash: string): void {
      entries = new Map([...entries].filter(([hash]) => hash !== tokenHash));
    },
    isTrusted(tokenHash: string): boolean {
      const entry = entries.get(tokenHash);
      return entry !== undefined && isFresh(entry);
    },
    size(): number {
      return entries.size;
    },
  };
}

// On globalThis for the same reason as the database client: one per server,
// however many times Next loads this file.
const holder = globalThis as unknown as { shaymaasSessions?: ReturnType<typeof createSessionCache> };

export function sessionCache() {
  holder.shaymaasSessions ??= createSessionCache();
  return holder.shaymaasSessions;
}
