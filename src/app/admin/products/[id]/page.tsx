import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { countLoafOrders, getAdminProduct } from "@/lib/admin-catalogue";
import { BackLink } from "@/components/admin/BackLink";
import { DeleteLoaf } from "@/components/admin/DeleteLoaf";
import { PhotoManager } from "@/components/admin/PhotoManager";
import { ProductForm } from "@/components/admin/ProductForm";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "Edit loaf",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ added?: string }>;
}) {
  await requireAdmin();

  const [{ id }, { added }] = await Promise.all([params, searchParams]);
  const [product, orderCount] = await Promise.all([getAdminProduct(id), countLoafOrders(id)]);
  if (!product) notFound();

  const large = product.variants.find((v) => v.size === "large");
  const mini = product.variants.find((v) => v.size === "mini");
  // A size that was never put on sale is stored at 0; show an empty box.
  const priceOf = (variant: typeof large) => (variant && variant.priceEgp > 0 ? variant.priceEgp : null);

  return (
    <>
      <AdminNav current="products" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <BackLink href="/admin/products">← All products</BackLink>

        <div className="mx-auto grid max-w-[860px] gap-[22px]">
          <header>
            <p className="text-xs uppercase tracking-[0.2em] text-sand">Products</p>
            <h1 className="mt-2 font-serif text-[42px] font-normal leading-[1.1] text-ink">{product.nameEn}</h1>
            <p lang="ar" className="mt-1 text-xl text-muted">
              {product.nameAr}
            </p>
            <p className="mt-3 text-[15px] text-body">
              {product.isActive ? (
                <Link href={`/bread/${product.slug}`} target="_blank" rel="noopener" className="text-accent">
                  View on the website ↗
                </Link>
              ) : (
                <span className="rounded-full bg-panel px-[14px] py-[7px] text-[13px] font-medium text-muted">
                  Hidden from the website
                </span>
              )}
            </p>
          </header>

          {added && (
            <p
              role="status"
              className="rounded-tile-sm bg-status-confirmed-bg px-5 py-4 text-[15px] leading-[1.6] text-status-confirmed-fg"
            >
              {product.isActive ? (
                <>
                  Loaf added, and it&rsquo;s on the website now. Add a photo or two, so its card
                  doesn&rsquo;t show an empty space.
                </>
              ) : (
                <>
                  Loaf added. Add a photo or two, then tick &ldquo;Show this loaf on the
                  website&rdquo; below when it&rsquo;s ready.
                </>
              )}
            </p>
          )}

          <PhotoManager productId={product.id} photos={product.images} />

          <ProductForm
            productId={product.id}
            values={{
              nameEn: product.nameEn,
              nameAr: product.nameAr,
              descriptionEn: product.descriptionEn,
              descriptionAr: product.descriptionAr,
              ingredientsEn: product.ingredientsEn,
              ingredientsAr: product.ingredientsAr,
              largePrice: priceOf(large),
              miniPrice: priceOf(mini),
              largeOnSale: large?.isActive ?? false,
              miniOnSale: mini?.isActive ?? false,
              isActive: product.isActive,
            }}
          />

          <DeleteLoaf
            productId={product.id}
            name={product.nameEn}
            photoCount={product.images.length}
            orderCount={orderCount}
          />
        </div>
      </div>
    </>
  );
}
