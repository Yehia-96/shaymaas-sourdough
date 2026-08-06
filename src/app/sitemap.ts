import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/products";

/**
 * Being indexable is most of the reason this site is server-rendered, so the
 * sitemap is generated from the live catalogue rather than maintained by hand.
 */
const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://shaymaas-sourdough.example";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getProducts();

  const pages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/price-list`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/custom-orders`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/faq`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/contact`, changeFrequency: "monthly", priority: 0.6 },
  ];

  for (const product of products) {
    pages.push({
      url: `${BASE}/bread/${product.slug}`,
      changeFrequency: "monthly",
      priority: 0.8,
    });
  }

  return pages;
}
