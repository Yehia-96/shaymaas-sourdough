import path from "node:path";
import { defineConfig } from "prisma/config";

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

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
});
