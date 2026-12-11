import { PrismaClient } from "@prisma/client";

// Next's dev server hot-reloads modules, which would otherwise open a new pool
// on every edit until Postgres refuses connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    // In production, errors carry just the reason: the default also reprints
    // the failed call, arguments and all (an uploaded photo's bytes, say).
    errorFormat: process.env.NODE_ENV === "production" ? "minimal" : "colorless",
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
