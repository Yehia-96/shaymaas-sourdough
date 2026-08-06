import { cache } from "react";
import { db } from "./db";
import type { LoafSize } from "@prisma/client";

/**
 * Product reads, shared by the API routes and the server components that
 * render the pages. Both languages always come back — per the handoff, the
 * client picks, we don't content-negotiate on the server.
 */

const productShape = {
  id: true,
  slug: true,
  nameEn: true,
  nameAr: true,
  descriptionEn: true,
  descriptionAr: true,
  ingredientsEn: true,
  ingredientsAr: true,
  sortOrder: true,
  variants: {
    where: { isActive: true },
    select: { id: true, size: true, priceEgp: true },
    orderBy: { size: "asc" },
  },
  images: {
    select: { url: true, alt: true, isPrimary: true, sortOrder: true },
    orderBy: { sortOrder: "asc" },
  },
} as const;

export type ProductDto = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  ingredientsEn: string;
  ingredientsAr: string;
  sortOrder: number;
  variants: { id: string; size: LoafSize; priceEgp: number }[];
  images: { url: string; alt: string; isPrimary: boolean; sortOrder: number }[];
};

export const getProducts = cache(async (): Promise<ProductDto[]> => {
  return db.product.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: productShape,
  });
});

export const getProduct = cache(async (slug: string): Promise<ProductDto | null> => {
  return db.product.findFirst({
    where: { slug, isActive: true },
    select: productShape,
  });
});

/** Convenience for the card grid and price list, which are size-specific. */
export function variantFor(product: ProductDto, size: LoafSize) {
  return product.variants.find((v) => v.size === size);
}

export function primaryImage(product: ProductDto) {
  return product.images.find((i) => i.isPrimary) ?? product.images[0];
}
