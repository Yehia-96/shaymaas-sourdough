import { db } from "./db";
import type { OrderInput } from "./validation";

/**
 * The only place order money is calculated. The client sends variant ids and
 * quantities; prices come from the database and the totals are derived here.
 * Whatever total the browser thinks it has is never read.
 */

export type PricedItem = {
  productVariantId: string;
  quantity: number;
  unitPriceEgp: number;
  lineTotalEgp: number;
};

export type PricedOrder = {
  items: PricedItem[];
  loafCount: number;
  breadTotalEgp: number;
  totalEgp: number; // v2: breadTotalEgp + deliveryFeeEgp
};

export class UnavailableVariantsError extends Error {
  constructor(readonly variantIds: string[]) {
    super("Some loaves are no longer available");
    this.name = "UnavailableVariantsError";
  }
}

export async function priceOrder(items: OrderInput["items"]): Promise<PricedOrder> {
  const ids = items.map((i) => i.productVariantId);

  const variants = await db.productVariant.findMany({
    where: { id: { in: ids }, isActive: true, product: { isActive: true } },
    select: { id: true, priceEgp: true },
  });

  const priceById = new Map(variants.map((v) => [v.id, v.priceEgp]));

  // Unknown ids and deactivated products fail the same way — we don't tell an
  // anonymous caller which of the two it was.
  const missing = ids.filter((id) => !priceById.has(id));
  if (missing.length > 0) throw new UnavailableVariantsError(missing);

  const priced = items.map((item) => {
    const unitPriceEgp = priceById.get(item.productVariantId)!;
    return {
      productVariantId: item.productVariantId,
      quantity: item.quantity,
      unitPriceEgp,
      lineTotalEgp: unitPriceEgp * item.quantity,
    };
  });

  const breadTotalEgp = priced.reduce((sum, i) => sum + i.lineTotalEgp, 0);

  return {
    items: priced,
    loafCount: priced.reduce((sum, i) => sum + i.quantity, 0),
    breadTotalEgp,
    totalEgp: breadTotalEgp,
  };
}
