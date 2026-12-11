import type { LoafSize } from "@prisma/client";

/**
 * Keeps a stored basket in step with the live catalogue.
 *
 * Basket lines carry a display snapshot (name, price, photo) so they can render
 * from localStorage without a request. Once the baker can change prices and
 * photos from the admin, those snapshots go stale: a basket filled last week
 * would show last week's price, and the server — which reprices every order
 * from the database — would then confirm a different total. Reconciling on load
 * means the basket always shows what the order will actually cost.
 */

export type CatalogueVariant = {
  variantId: string;
  productSlug: string;
  nameEn: string;
  nameAr: string;
  size: LoafSize;
  priceEgp: number;
  imageUrl: string;
};

export type BasketLine = CatalogueVariant & { quantity: number };

export type ReconcileResult = {
  lines: BasketLine[];
  /** Lines for loaves (or sizes) no longer on sale. */
  dropped: BasketLine[];
  changed: boolean;
};

function sameSnapshot(a: BasketLine, b: BasketLine): boolean {
  return (
    a.productSlug === b.productSlug &&
    a.nameEn === b.nameEn &&
    a.nameAr === b.nameAr &&
    a.size === b.size &&
    a.priceEgp === b.priceEgp &&
    a.imageUrl === b.imageUrl
  );
}

/** Pure: returns new lines and never modifies the ones passed in. */
export function reconcileBasket(lines: BasketLine[], catalogue: CatalogueVariant[]): ReconcileResult {
  const live = new Map(catalogue.map((variant) => [variant.variantId, variant]));
  const kept: BasketLine[] = [];
  const dropped: BasketLine[] = [];
  let changed = false;

  for (const line of lines) {
    const current = live.get(line.variantId);
    if (!current) {
      dropped.push(line);
      changed = true;
      continue;
    }

    const refreshed: BasketLine = { ...current, quantity: line.quantity };
    if (sameSnapshot(line, refreshed)) {
      kept.push(line);
    } else {
      kept.push(refreshed);
      changed = true;
    }
  }

  return { lines: kept, dropped, changed };
}
