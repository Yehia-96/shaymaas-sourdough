import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getAdminProducts, type AdminProductRow } from "@/lib/admin-catalogue";
import { formatEgp, SIZE_LABEL } from "@/lib/format";
import { BackLink } from "@/components/admin/BackLink";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "Products",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function Prices({ variants }: { variants: AdminProductRow["variants"] }) {
  return (
    <p className="text-[15px] text-body">
      {variants.map((variant, i) => (
        <span key={variant.size}>
          {i > 0 && <span aria-hidden> · </span>}
          {SIZE_LABEL[variant.size].en}{" "}
          {variant.isActive ? (
            <b className="font-medium tabular-nums text-ink">{formatEgp(variant.priceEgp)}</b>
          ) : (
            <span className="text-sand">not on sale</span>
          )}
        </span>
      ))}
      <span className="text-faint"> EGP</span>
    </p>
  );
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  await requireAdmin();
  const [products, { deleted }] = await Promise.all([getAdminProducts(), searchParams]);

  return (
    <>
      <AdminNav current="products" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <BackLink href="/admin">← Back to the dashboard</BackLink>

        <div className="mx-auto max-w-[960px]">
          <div className="mb-7 flex items-end justify-between gap-4 max-sm:flex-col max-sm:items-start">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-sand">Internal</p>
              <h1 className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink">Products</h1>
              <p className="max-w-[560px] text-base leading-[1.7] text-body">
                Photos, prices and descriptions for every loaf. Changes show on the website straight
                away; orders already sent keep the price they were placed at.
              </p>
            </div>
            <Link
              href="/admin/products/new"
              className="shrink-0 rounded-full bg-cta px-7 py-[14px] text-[15px] font-medium text-[#2a2015] no-underline transition-colors hover:bg-cta-hover hover:no-underline"
            >
              + Add a loaf
            </Link>
          </div>

          {deleted === "1" && (
            <p
              role="status"
              className="mb-6 rounded-tile-sm bg-status-confirmed-bg px-5 py-4 text-[15px] leading-[1.6] text-status-confirmed-fg"
            >
              Loaf deleted. It&rsquo;s gone from the website too.
            </p>
          )}

          {products.length === 0 ? (
            <div className="rounded-admin border border-line bg-card p-10 text-center">
              <p className="font-serif text-card text-ink">No loaves yet</p>
              <p className="mt-2 text-base text-body">Add the first one and it will appear here.</p>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-admin border border-line bg-card">
              {products.map((product, i) => {
                const photo = product.images[0];
                return (
                  <li key={product.id} className={i > 0 ? "border-t border-line-soft" : ""}>
                    <Link
                      href={`/admin/products/${product.id}`}
                      className="grid grid-cols-[88px_1fr_auto] items-center gap-5 px-6 py-4 no-underline transition-colors hover:bg-panel hover:no-underline max-sm:grid-cols-[64px_1fr] max-sm:gap-3 max-sm:px-4"
                    >
                      <div className="relative h-[66px] overflow-hidden rounded-xl bg-panel max-sm:h-12">
                        {photo && <Image src={photo.url} alt="" fill sizes="88px" className="object-cover" />}
                      </div>

                      <div className="min-w-0">
                        <p className="font-serif text-[21px] text-ink">{product.nameEn}</p>
                        <p lang="ar" className="text-sm text-faint">
                          {product.nameAr}
                        </p>
                        <Prices variants={product.variants} />
                      </div>

                      <div className="flex flex-col items-end gap-2 text-right max-sm:col-start-2 max-sm:flex-row max-sm:items-center max-sm:justify-start">
                        <span
                          className={`rounded-full px-[14px] py-[7px] text-[13px] font-medium ${
                            product.isActive
                              ? "bg-status-confirmed-bg text-status-confirmed-fg"
                              : "bg-panel text-muted"
                          }`}
                        >
                          {product.isActive ? "On the website" : "Hidden"}
                        </span>
                        <span className="text-sm text-faint">
                          {product._count.images === 0
                            ? "No photos"
                            : `${product._count.images} photo${product._count.images === 1 ? "" : "s"}`}
                          <span className="text-accent"> · Edit →</span>
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
