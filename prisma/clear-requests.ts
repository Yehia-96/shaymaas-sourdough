/**
 * Deletes every order, custom request and contact message, and resets the
 * reference sequences. The catalogue, settings and admin accounts are left
 * alone.
 *
 * For clearing demo/test data before launch:  npm run db:clear-requests
 *
 * Destructive and irreversible — it refuses to run against a database whose
 * URL doesn't look like a development one unless CONFIRM_CLEAR=yes is set.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  const looksLocal = /localhost|127\.0\.0\.1/.test(url);

  if (!looksLocal && process.env.CONFIRM_CLEAR !== "yes") {
    console.error(
      "Refusing to clear a non-local database.\n" +
        "If you really mean it, re-run with CONFIRM_CLEAR=yes.",
    );
    process.exit(1);
  }

  const orders = await prisma.order.deleteMany({});
  const customs = await prisma.customRequest.deleteMany({});
  const messages = await prisma.contactMessage.deleteMany({});

  await prisma.$executeRawUnsafe(`ALTER SEQUENCE "Order_orderNumber_seq" RESTART WITH 1001`);
  await prisma.$executeRawUnsafe(
    `ALTER SEQUENCE "CustomRequest_requestNumber_seq" RESTART WITH 5001`,
  );

  console.log(
    `Cleared ${orders.count} orders, ${customs.count} custom requests, ${messages.count} messages.`,
  );
  console.log("References restart at #1001 and #5001.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
