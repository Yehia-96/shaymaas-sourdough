/**
 * The database address for Prisma's command-line tool (migrations, seeding,
 * Studio), which isn't always the one the site itself runs on.
 *
 * On Neon the site connects through the pooler: PgBouncer in transaction mode,
 * the `-pooler` hostname, which shares a few database sessions among many
 * clients. Prisma's CLI needs a session of its own. `migrate deploy` holds an
 * advisory lock for its whole run, and over the pooler that lock is left behind
 * on a shared session, where it blocks every later run (error P1002). Neon's
 * advice is to give the CLI the direct connection: the same address without
 * `-pooler` in the first part of the hostname.
 *
 * DIRECT_URL, or DATABASE_URL_UNPOOLED as Neon's integrations name it, wins
 * when it's set. Any other address, including other providers' poolers whose
 * direct address isn't named this way, is returned unchanged.
 *
 * Used by prisma.config.ts only; the site never reads it.
 */

const NEON_DOMAIN = ".neon.tech";
const POOLER_SUFFIX = "-pooler";

type Env = Record<string, string | undefined>;

export function cliDatabaseUrl(env: Env): string | undefined {
  const override = [env.DIRECT_URL, env.DATABASE_URL_UNPOOLED].find((value) => value?.trim());
  if (override) return override.trim();

  return env.DATABASE_URL ? withoutPooler(env.DATABASE_URL) : undefined;
}

function withoutPooler(address: string): string {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return address;
  }

  // Hostnames are case-insensitive, and URL leaves a postgres one as written.
  const [first = "", ...rest] = url.hostname.split(".");
  const isNeonPooler =
    url.hostname.toLowerCase().endsWith(NEON_DOMAIN) && first.toLowerCase().endsWith(POOLER_SUFFIX);
  if (!isNeonPooler) return address;

  url.hostname = [first.slice(0, -POOLER_SUFFIX.length), ...rest].join(".");
  return url.href;
}
