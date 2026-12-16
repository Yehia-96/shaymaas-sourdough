import { NextResponse, after } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { orderInput, fieldErrors } from "@/lib/validation";
import { priceOrder, UnavailableVariantsError } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { checkWantedDate, dateOnly, earliestWantedDate } from "@/lib/dates";
import { rateLimit, clientIp, LIMITS } from "@/lib/rate-limit";
import { orderNotification } from "@/lib/notify";
import { announce } from "@/lib/announce";
import { orderAlert } from "@/lib/alerts";
import { orderReference, variantName, SIZE_LABEL } from "@/lib/format";

/** Order requests are never cached. */
export const dynamic = "force-dynamic";

const DUPLICATE_WINDOW_MS = 2 * 60 * 1000;

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const limited = rateLimit(`orders:${ip}`, LIMITS.orders.limit, LIMITS.orders.windowMs);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  const parsed = orderInput.safeParse(body);
  if (!parsed.success) {
    // The honeypot lives in the same schema, so a bot that filled it lands
    // here. Answer 200 with a plausible shape so it doesn't learn to retry.
    if (parsed.error.issues.some((i) => i.path[0] === "website")) {
      return NextResponse.json({ reference: "#0000", totalEgp: 0, status: "new" });
    }
    return NextResponse.json(
      { error: "Please check the form", fields: fieldErrors(parsed.error) },
      { status: 422 },
    );
  }

  const input = parsed.data;
  const settings = await getSettings();

  const dateProblem = checkWantedDate(input.wantedDate, settings.leadTimeHours);
  if (dateProblem) {
    const message =
      dateProblem === "too-soon"
        ? `We need ${settings.leadTimeHours} hours' notice — the earliest we can bake for is ${earliestWantedDate(settings.leadTimeHours)}.`
        : "Please choose a date within the next 90 days.";
    return NextResponse.json(
      { error: message, fields: { wantedDate: message } },
      { status: 422 },
    );
  }

  let priced;
  try {
    priced = await priceOrder(input.items);
  } catch (error) {
    if (error instanceof UnavailableVariantsError) {
      return NextResponse.json(
        { error: "Some loaves in your basket are no longer available.", fields: { items: "Unavailable" } },
        { status: 409 },
      );
    }
    throw error;
  }

  if (settings.minOrderEgp && priced.totalEgp < settings.minOrderEgp) {
    const message = `Minimum order is ${settings.minOrderEgp} EGP.`;
    return NextResponse.json({ error: message, fields: { items: message } }, { status: 422 });
  }

  const existing = (orderNumber: number, totalEgp: number, status: string) =>
    NextResponse.json({
      reference: orderReference(orderNumber),
      totalEgp,
      status,
      duplicate: true,
    });

  // Double-submits: same number, same wanted date, same money, inside two
  // minutes. Return the original rather than an error — from the customer's
  // side a second tap should look like it worked, not like it failed.
  //
  // This is a read-then-write, so it can lose a genuine race; the unique
  // submissionId below is what actually makes that safe.
  const recent = await db.order.findFirst({
    where: {
      customerPhone: input.customerPhone,
      wantedDate: dateOnly(input.wantedDate),
      totalEgp: priced.totalEgp,
      createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    },
    orderBy: { createdAt: "desc" },
    select: { orderNumber: true, totalEgp: true, status: true },
  });
  if (recent) return existing(recent.orderNumber, recent.totalEgp, recent.status);

  const orderSelect = {
    id: true,
    orderNumber: true,
    totalEgp: true,
    status: true,
    items: {
      select: {
        quantity: true,
        variant: {
          select: { size: true, product: { select: { nameEn: true, nameAr: true } } },
        },
      },
    },
  } as const;

  let order;
  try {
    order = await db.order.create({
      data: {
        submissionId: input.submissionId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        wantedDate: dateOnly(input.wantedDate),
        slicing: input.slicing,
        notes: input.notes || null,
        locale: input.locale,
        breadTotalEgp: priced.breadTotalEgp,
        totalEgp: priced.totalEgp,
        items: { createMany: { data: priced.items } },
      },
      select: orderSelect,
    });
  } catch (error) {
    // P2002 on submissionId: another request with the same key got there
    // first, so this is the losing half of a double-tap. Hand back the order
    // that did land.
    if (
      input.submissionId &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const won = await db.order.findUnique({
        where: { submissionId: input.submissionId },
        select: { orderNumber: true, totalEgp: true, status: true },
      });
      if (won) return existing(won.orderNumber, won.totalEgp, won.status);
    }
    throw error;
  }

  // After the customer has their answer: the order is saved, and an alert
  // that's slow or fails must not hold up or fail their request.
  const placed = order;
  after(() =>
    announce(
      { kind: "order", id: placed.id, number: placed.orderNumber, name: input.customerName, totalEgp: placed.totalEgp },
      orderAlert({
        id: placed.id,
        orderNumber: placed.orderNumber,
        customerName: input.customerName,
        totalEgp: placed.totalEgp,
        wantedDate: dateOnly(input.wantedDate),
        items: placed.items.map((i) => ({ quantity: i.quantity, name: i.variant.product.nameEn, size: i.variant.size })),
      }),
      orderNotification({
        orderNumber: placed.orderNumber,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        wantedDate: input.wantedDate,
        slicing: input.slicing,
        notes: input.notes,
        totalEgp: placed.totalEgp,
        lines: placed.items.map(
          (i) =>
            `${i.quantity}× ${variantName(i.variant.product, i.variant.size, "en")} (${SIZE_LABEL[i.variant.size].en})`,
        ),
      }),
    ),
  );

  return NextResponse.json(
    {
      reference: orderReference(order.orderNumber),
      totalEgp: order.totalEgp,
      status: order.status,
    },
    { status: 201 },
  );
}
