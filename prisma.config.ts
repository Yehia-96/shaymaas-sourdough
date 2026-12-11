import path from "node:path";
import { defineConfig } from "prisma/config";
import { cliDatabaseUrl } from "./src/lib/database-url";

/**
 * Prisma 6+ reads its config from here rather than `package.json#prisma`,
 * which is deprecated and goes away in Prisma 7.
 *
 * Unlike the CLI's old behaviour, this file does not load .env implicitly, so
 * do it here — `prisma db push` and `prisma db seed` both need DATABASE_URL.
 */
try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  // No .env — fine when DATABASE_URL comes from the real environment.
}

// Every Prisma command (migrations above all) gets the direct connection when
// DATABASE_URL is Neon's pooler; see lib/database-url.ts for why. This changes
// the CLI's own process, and what it starts (the seed script) inherits it;
// `next build` and the site run separately and keep the pooled one.
const cliUrl = cliDatabaseUrl(process.env);
if (cliUrl) process.env.DATABASE_URL = cliUrl;

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
});
