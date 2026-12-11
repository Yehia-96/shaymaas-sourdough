import "server-only";

import type { Prisma } from "@prisma/client";
import { db } from "./db";

/**
 * Reads and helpers for the admin product screens. Unlike `lib/products.ts`,
 * these include hidden loaves and sizes that are off sale — the admin has to
 * be able to see and switch them back on.
 */

export async function getAdminProducts() {
  return db.product.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      slug: true,
      nameEn: true,
      nameAr: true,
      isActive: true,
      variants: {
        select: { size: true, priceEgp: true, isActive: true },
        orderBy: { size: "asc" },
      },
      images: {
        select: { url: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        take: 1,
      },
      _count: { select: { images: true } },
    },
  });
}

export type AdminProductRow = Awaited<ReturnType<typeof getAdminProducts>>[number];

export async function getAdminProduct(id: string) {
  return db.product.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      nameEn: true,
      nameAr: true,
      descriptionEn: true,
      descriptionAr: true,
      ingredientsEn: true,
      ingredientsAr: true,
      isActive: true,
      variants: { select: { size: true, priceEgp: true, isActive: true } },
      images: {
        select: { id: true, url: true, alt: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });
}

/**
 * Holds the loaf's row until the transaction ends. Every change to a loaf's
 * photos takes this first, so two at once (two tabs, or an upload racing a
 * delete) run one after the other: the photo limit is counted against what's
 * committed, and renumbering never interleaves.
 */
export async function lockProduct(tx: Prisma.TransactionClient, productId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
}

/**
 * Renumbers a loaf's photos 0, 1, 2… and marks the first as the main one.
 *
 * The homepage card shows the photo flagged `isPrimary`; the product page
 * leads with the lowest `sortOrder`. Keeping the two in step after every
 * change means "main photo" means the same thing everywhere.
 *
 * Pass `order` (photo ids, first to last) to reorder; otherwise the current
 * order is kept and only gaps and flags are fixed.
 */
export async function normalisePhotoOrder(
  tx: Prisma.TransactionClient,
  productId: string,
  order?: string[],
): Promise<void> {
  const photos = await tx.productImage.findMany({
    where: { productId },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true, sortOrder: true, isPrimary: true },
  });

  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const ids = order ?? photos.map((photo) => photo.id);

  for (const [index, id] of ids.entries()) {
    const photo = byId.get(id);
    if (!photo) continue;
    const isPrimary = index === 0;
    if (photo.sortOrder !== index || photo.isPrimary !== isPrimary) {
      await tx.productImage.update({ where: { id }, data: { sortOrder: index, isPrimary } });
    }
  }
}

/** How many orders include this loaf, in either size. */
export function countLoafOrders(productId: string, client: Prisma.TransactionClient = db): Promise<number> {
  return client.order.count({ where: { items: { some: { variant: { productId } } } } });
}

/**
 * Deletes a loaf with its sizes, photos and stored photo files (the database
 * cascades to all three), unless an order includes it. Returns how many
 * orders stood in the way, and whether this call deleted it (with no orders
 * and nothing deleted, it had gone already).
 *
 * Holds the loaf's lock first, like every photo change, so an upload can't
 * add a photo to it halfway through. An order placed between the count and
 * the delete is still safe: the database won't delete a size an order points
 * at, so the delete fails instead, and trying again finds the order.
 */
export async function deleteLoafUnlessOrdered(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<{ orders: number; deleted: boolean }> {
  await lockProduct(tx, productId);
  const orders = await countLoafOrders(productId, tx);
  if (orders > 0) return { orders, deleted: false };
  const { count } = await tx.product.deleteMany({ where: { id: productId } });
  return { orders, deleted: count > 0 };
}
