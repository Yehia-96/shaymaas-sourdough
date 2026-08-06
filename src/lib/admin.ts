import "server-only";

import { db } from "./db";
import { cairoDateString, dateOnly } from "./dates";
import { orderReference, maskPhone, SIZE_LABEL } from "./format";
import type { OrderStatus, CustomRequestStatus } from "@prisma/client";

/**
 * Dashboard reads.
 *
 * The design's order table mixes two entities — row #1040 is a custom request
 * showing "quote" instead of a price, sitting between orders — so the queue is
 * a discriminated union rather than a list of orders. They need different
 * actions ("Confirm" vs "Reply"), which is also why their reference numbers
 * come from different bands.
 */

export type QueueRow =
  | {
      kind: "order";
      id: string;
      reference: string;
      customerName: string;
      maskedPhone: string;
      summary: string;
      date: Date;
      totalEgp: number;
      status: OrderStatus;
      createdAt: Date;
    }
  | {
      kind: "custom";
      id: string;
      reference: string;
      customerName: string;
      maskedPhone: string;
      summary: string;
      date: Date;
      /** Null until priced — the table shows "quote". */
      quoteEgp: number | null;
      status: CustomRequestStatus;
      createdAt: Date;
    };

export type QueueTab = "all" | "new" | "confirmed";

export function isQueueTab(value: string | undefined): value is QueueTab {
  return value === "all" || value === "new" || value === "confirmed";
}

/** "1× Double Chocolate · 2× Classic (sliced)" */
function describeItems(
  items: { quantity: number; variant: { size: string; product: { nameEn: string } } }[],
  slicing: string,
): string {
  const parts = items.map((i) => {
    const name = i.variant.product.nameEn.replace(/ Sourdough$/, "");
    const size = i.variant.size === "mini" ? " mini" : "";
    return `${i.quantity}× ${name}${size}`;
  });
  return parts.join(" · ") + (slicing === "sliced" ? " (sliced)" : "");
}

export async function getQueue(tab: QueueTab): Promise<QueueRow[]> {
  const orderStatuses: OrderStatus[] =
    tab === "new" ? ["new"] : tab === "confirmed" ? ["confirmed"] : ["new", "confirmed", "baked"];

  // Custom requests have no "confirmed" state; "accepted" is the equivalent.
  const customStatuses: CustomRequestStatus[] =
    tab === "new" ? ["new"] : tab === "confirmed" ? ["accepted"] : ["new", "quoted", "accepted"];

  const [orders, customs] = await Promise.all([
    db.order.findMany({
      where: { status: { in: orderStatuses } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        wantedDate: true,
        totalEgp: true,
        status: true,
        slicing: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            variant: { select: { size: true, product: { select: { nameEn: true } } } },
          },
        },
      },
    }),
    db.customRequest.findMany({
      where: { status: { in: customStatuses } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        requestNumber: true,
        name: true,
        phone: true,
        dateNeeded: true,
        message: true,
        quoteEgp: true,
        status: true,
        occasion: true,
        createdAt: true,
      },
    }),
  ]);

  const rows: QueueRow[] = [
    ...orders.map(
      (o): QueueRow => ({
        kind: "order",
        id: o.id,
        reference: orderReference(o.orderNumber),
        customerName: o.customerName,
        maskedPhone: maskPhone(o.customerPhone),
        summary: describeItems(o.items, o.slicing),
        date: o.wantedDate,
        totalEgp: o.totalEgp,
        status: o.status,
        createdAt: o.createdAt,
      }),
    ),
    ...customs.map(
      (c): QueueRow => ({
        kind: "custom",
        id: c.id,
        reference: `#${c.requestNumber}`,
        customerName: c.name,
        maskedPhone: maskPhone(c.phone),
        summary: `Custom request — ${c.occasion} · ${c.message.slice(0, 60)}${c.message.length > 60 ? "…" : ""}`,
        date: c.dateNeeded,
        quoteEgp: c.quoteEgp,
        status: c.status,
        createdAt: c.createdAt,
      }),
    ),
  ];

  // Interleave both kinds newest-first, as the design's table does.
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/**
 * The next day there's confirmed baking to do. Past dates are ignored — a
 * confirmed order for last Friday shouldn't drag the bake sheet backwards.
 */
export async function getNextBakeDate(): Promise<Date | null> {
  const today = dateOnly(cairoDateString());
  const next = await db.order.findFirst({
    where: { status: "confirmed", wantedDate: { gte: today } },
    orderBy: { wantedDate: "asc" },
    select: { wantedDate: true },
  });
  return next?.wantedDate ?? null;
}

export type Stats = {
  newRequests: number;
  confirmedForNextBake: number;
  loavesToBake: number;
  pipelineValueEgp: number;
  nextBakeDate: Date | null;
};

export async function getStats(): Promise<Stats> {
  const nextBakeDate = await getNextBakeDate();

  const [newOrders, newCustoms, confirmed, pipeline] = await Promise.all([
    db.order.count({ where: { status: "new" } }),
    db.customRequest.count({ where: { status: "new" } }),
    nextBakeDate
      ? db.order.findMany({
          where: { status: "confirmed", wantedDate: nextBakeDate },
          select: { items: { select: { quantity: true } } },
        })
      : Promise.resolve([]),
    // Money already committed or awaiting a decision. Custom requests are
    // excluded — they're unpriced until quoted.
    db.order.aggregate({
      where: { status: { in: ["new", "confirmed"] } },
      _sum: { totalEgp: true },
    }),
  ]);

  return {
    newRequests: newOrders + newCustoms,
    confirmedForNextBake: confirmed.length,
    loavesToBake: confirmed.reduce(
      (n, o) => n + o.items.reduce((m, i) => m + i.quantity, 0),
      0,
    ),
    pipelineValueEgp: pipeline._sum.totalEgp ?? 0,
    nextBakeDate,
  };
}

export type BakeSheetLine = { label: string; quantity: number };

/** Confirmed orders for a date, aggregated by loaf and size. */
export async function getBakeSheet(date: Date | null): Promise<BakeSheetLine[]> {
  if (!date) return [];

  const orders = await db.order.findMany({
    where: { status: "confirmed", wantedDate: date },
    select: {
      items: {
        select: {
          quantity: true,
          variant: {
            select: { size: true, product: { select: { nameEn: true, sortOrder: true } } },
          },
        },
      },
    },
  });

  const totals = new Map<string, { label: string; sortOrder: number; quantity: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      const name = item.variant.product.nameEn.replace(/ Sourdough$/, "");
      const label = `${name} (${SIZE_LABEL[item.variant.size].en.toLowerCase()})`;
      const existing = totals.get(label);
      if (existing) existing.quantity += item.quantity;
      else
        totals.set(label, {
          label,
          sortOrder: item.variant.product.sortOrder,
          quantity: item.quantity,
        });
    }
  }

  // Menu order, so the sheet reads the same way as the price list.
  return [...totals.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
    .map(({ label, quantity }) => ({ label, quantity }));
}
