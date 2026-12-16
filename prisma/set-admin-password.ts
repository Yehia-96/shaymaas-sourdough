/**
 * Sets an existing admin's password.
 *
 *   ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run admin:set-password
 *
 * Needed because passwords are stored as one-way scrypt hashes — a forgotten
 * one can't be recovered, only replaced — and because `db seed` upserts by
 * email and deliberately won't overwrite an existing password.
 *
 * Refuses to create accounts. If the email doesn't match an existing admin it
 * says so rather than quietly making a second one, which is what a typo would
 * otherwise produce.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

const MIN_LENGTH = 12;

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  // Say which database this is, so a wrong DATABASE_URL is obvious before
  // anything changes.
  const host = (process.env.DATABASE_URL ?? "").match(/@([^/]+)\//)?.[1] ?? "unknown host";
  console.log(`Target database: ${host}`);

  if (!email || !password) {
    console.error("\nSet ADMIN_EMAIL and ADMIN_PASSWORD.");
    process.exit(1);
  }

  if (password.length < MIN_LENGTH) {
    console.error(
      `\nPassword is ${password.length} characters; use at least ${MIN_LENGTH}.` +
        "\nThis account can read every customer's name and phone number.",
    );
    process.exit(1);
  }

  if (/[\r\n]/.test(password)) {
    console.error(
      "\nPassword contains a line break — usually a CRLF file saved by Notepad." +
        "\nYou would not be able to type it at the login form.",
    );
    process.exit(1);
  }

  const existing = await prisma.adminUser.findUnique({
    where: { email },
    select: { id: true, displayName: true },
  });

  if (!existing) {
    const all = await prisma.adminUser.findMany({ select: { email: true } });
    console.error(`\nNo admin with the email ${email}.`);
    console.error(
      all.length
        ? `Accounts on this database: ${all.map((a) => a.email).join(", ")}`
        : "This database has no admin accounts — use `npm run db:seed` with SEED_ADMIN_* to create one.",
    );
    process.exit(1);
  }

  await prisma.adminUser.update({
    where: { email },
    data: { passwordHash: hashPassword(password) },
  });

  // Existing sessions survive a password change unless they're cleared, which
  // is the wrong default here: if the password is being reset because it was
  // lost or exposed, any session opened with it should stop working too.
  const { count } = await prisma.session.deleteMany({ where: { adminUserId: existing.id } });

  console.log(`\nPassword updated for ${email} (${existing.displayName}).`);
  console.log(
    count > 0
      ? `${count} existing session${count === 1 ? "" : "s"} signed out.`
      : "No active sessions to sign out.",
  );
  // The live site trusts a session it checked within the hour for its "anything
  // new?" updates (src/lib/session-cache.ts), so those can carry on that long.
  if (count > 0) {
    console.log(
      "An open dashboard can keep getting new-order updates for up to an hour. Restart the site to stop them at once.",
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
