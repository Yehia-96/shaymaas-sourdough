import "server-only";

import { db } from "./db";
import { dateOnly } from "./dates";
import type { MoneyCustom, MoneyOrder, MoneyRange } from "./money";

/**
 * The orders and accepted custom orders a money range covers, shaped for
 * summarizeMoney. Cancelled orders aren't fetched at all. The range is at
 * most about three years (resolveRange), which bounds what's read.
 */
export async function loadMoney(range: MoneyRange): Promise<{ orders: MoneyOrder[]; customs: MoneyCustom[] }> {
  const between = { gte: dateOnly(range.from), lte: dateOnly(range.to) };

  const [orders, customs] = await Promise.all([
    db.order.findMany({
      where: { wantedDate: between, status: { in: ["new", "confirmed", "baked", "collected"] } },
      select: {
        status: true,
        wantedDate: true,
        totalEgp: true,
        items: {
          select: { quantity: true, lineTotalEgp: true, variant: { select: { product: { select: { nameEn: true } } } } },
        },
      },
    }),
    db.customRequest.findMany({
      where: { dateNeeded: between, status: "accepted", quoteEgp: { not: null } },
      select: { dateNeeded: true, quoteEgp: true },
    }),
  ]);

  return {
    orders: orders.map((order) => ({
      status: order.status,
      wantedDate: order.wantedDate,
      totalEgp: order.totalEgp,
      items: order.items.map((item) => ({
        name: item.variant.product.nameEn,
        quantity: item.quantity,
        lineTotalEgp: item.lineTotalEgp,
      })),
    })),
    customs: customs.flatMap(({ dateNeeded, quoteEgp }) => (quoteEgp === null ? [] : [{ dateNeeded, quoteEgp }])),
  };
}
