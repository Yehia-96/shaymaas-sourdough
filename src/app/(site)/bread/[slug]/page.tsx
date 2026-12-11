import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { sizesLabel } from "@/lib/catalogue";
import { getProduct, getProducts, primaryImage } from "@/lib/products";
import { Gallery } from "@/components/product/Gallery";
import { Picker } from "@/components/product/Picker";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Screen 3 — product detail.
 *
 * Statically generated per product: copy and photography are HTML by the time
 * the browser sees them, and only the gallery and picker hydrate.
 */

export const revalidate = 300;

export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Not found" };

  // A loaf added in the admin may have no English description or photo yet:
  // leave the description to the site default, and share the hero photo.
  const description = product.descriptionEn || undefined;
  const photo = primaryImage(product)?.url ?? "/images/hero-classic.jpg";

  return {
    title: product.nameEn,
    ...(description && { description }),
    openGraph: {
      title: product.nameEn,
      ...(description && { description }),
      images: [photo],
    },
  };
}

/**
 * Generic across the range, so it isn't a Product column. If the baker ever
 * wants it per-loaf or editable, it belongs in SiteSettings alongside the
 * other copy she controls.
 */
const KEEPING = "Cut-side down for 3 days, or slice and freeze for a month.";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const image = primaryImage(product);

  return (
    <div className="px-11 pt-10 pb-16 max-md:px-5">
      <Link
        href="/"
        className="mb-[22px] inline-flex items-center text-[15px] text-faint no-underline hover:text-accent hover:no-underline max-md:min-h-11"
      >
        ← Back to all bread
      </Link>

      <div className="grid grid-cols-[1.05fr_1fr] items-start gap-11 max-lg:grid-cols-1 max-lg:gap-8">
        <Gallery images={product.images} productName={product.nameEn} />

        <div>
          <p className="text-[13px] font-medium uppercase tracking-[0.18em] text-accent">
            {sizesLabel(product.variants.map((v) => v.size))}
            {SLICING_ENABLED && " · sliced on request"}
          </p>
          <h1 className="mt-[14px] mb-[6px] font-serif text-[50px] font-normal leading-[1.08] text-ink max-md:text-[34px]">
            {product.nameEn}
          </h1>
          <p lang="ar" className="text-xl text-muted">
            {product.nameAr}
          </p>
          {product.descriptionEn && (
            <p className="mt-5 max-w-[480px] text-[17px] leading-[1.75] text-pretty text-body">
              {product.descriptionEn}
            </p>
          )}
          {product.descriptionAr && (
            <p lang="ar" className="mt-3 max-w-[480px] text-base leading-[1.9] text-muted">
              {product.descriptionAr}
            </p>
          )}

          <Picker
            product={{ slug: product.slug, nameEn: product.nameEn, nameAr: product.nameAr }}
            variants={product.variants}
            imageUrl={image?.url ?? ""}
          />

          <div className="mt-[34px] grid grid-cols-2 gap-[14px] text-[15px] text-body max-sm:grid-cols-1">
            {(product.ingredientsEn || product.ingredientsAr) && (
              <div className="rounded-tile bg-panel p-4">
                <b className="mb-1 block font-medium text-ink">Ingredients</b>
                {product.ingredientsEn}
                {product.ingredientsAr && (
                  <span lang="ar" className="mt-2 block text-muted">
                    {product.ingredientsAr}
                  </span>
                )}
              </div>
            )}
            <div className="rounded-tile bg-panel p-4">
              <b className="mb-1 block font-medium text-ink">Keeping</b>
              {KEEPING}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
