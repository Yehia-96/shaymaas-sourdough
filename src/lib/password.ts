import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Password hashing.
 *
 * scrypt from node:crypto rather than Argon2id or bcrypt: both of those need a
 * native build, which is a recurring source of pain on Windows and in slim
 * container images. scrypt is memory-hard, in the standard library, and needs
 * no toolchain.
 *
 * Kept free of Next and Prisma imports so `prisma/seed.ts` can use it too.
 *
 * Stored format: scrypt$N$r$p$salt_b64$key_b64 — the parameters travel with
 * the hash, so they can be raised later without invalidating existing
 * passwords.
 */

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;

export function hashPassword(plain: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(plain, salt, KEY_LENGTH, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, n, r, p, saltB64, keyB64] = parts;
  const salt = Buffer.from(saltB64!, "base64");
  const expected = Buffer.from(keyB64!, "base64");

  let actual: Buffer;
  try {
    actual = scryptSync(plain, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      // scrypt at these parameters needs more than the default 32 MB budget.
      maxmem: 256 * 1024 * 1024,
    });
  } catch {
    return false;
  }

  // Constant-time: a plain === would leak how much of the hash matched.
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
