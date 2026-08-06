import type { Metadata } from "next";
import Link from "next/link";
import type { LoafSize } from "@prisma/client";
import { getProducts, variantFor } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { formatEgp, variantName, SIZE_LABEL } from "@/lib/format";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Screen 2 — price list.
 *
 * The size toggle is a URL parameter rather than client state: it makes
 * /price-list?size=mini a real, shareable, indexable page, and the whole screen
 * stays server-rendered with no client JavaScript at all.
 */

export const metadata: Metadata = {
  title: "Price list",
  description:
    "Every loaf and both sizes, in Egyptian pounds. Naturally fermented, handmade, no commercial yeast.",
};

const SIZES: LoafSize[] = ["large", "mini"];

function isSize(value: string | undefined): value is LoafSize {
  return value === "large" || value === "mini";
}

export default async function PriceListPage({
  searchParams,
}: {
  searchParams: Promise<{ size?: string }>;
}) {
  const { size } = await searchParams;
  const selected: LoafSize = isSize(size) ? size : "large";

  const [products, settings] = await Promise.all([getProducts(), getSettings()]);

  const rows = products
    .map((product) => ({ product, variant: variantFor(product, selected) }))
    .filter((row) => row.variant);

  return (
    <div className="px-11 pt-14 pb-16 max-md:px-5">
      <header className="mx-auto mb-9 max-w-[720px] text-center">
        <h1 className="mb-2 font-serif text-title font-normal text-ink">Price list</h1>
        <p lang="ar" className="text-[22px] text-muted">
          قائمة الأسعار
        </p>
        <p className="mt-4 text-base text-body">
          {/* Matches the strapline on the client's printed price list, which
              lists slicing separately rather than in this line. */}
          Naturally fermented · Handmade · No commercial yeast
          {SLICING_ENABLED && " · Sliced upon request"}
        </p>
      </header>

      <div className="mb-[30px] flex justify-center gap-2 text-[15px]">
        {SIZES.map((option) => {
          const isSelected = option === selected;
          return (
            <Link
              key={option}
              // The default view needs no parameter, so the canonical URL of
              // the page people actually link to stays clean.
              href={option === "large" ? "/price-list" : "/price-list?size=mini"}
              scroll={false}
              aria-current={isSelected ? "true" : undefined}
              className={`rounded-full px-[22px] py-[10px] no-underline transition-colors hover:no-underline ${
                isSelected
                  ? "bg-dark text-page"
                  : "border border-line-strong text-body hover:border-accent hover:text-accent"
              }`}
            >
              {SIZE_LABEL[option].en} · {SIZE_LABEL[option].grams}
            </Link>
          );
        })}
      </div>

      <div className="mx-auto max-w-[940px] overflow-hidden rounded-card border border-line bg-card">
        <div className="grid grid-cols-[1fr_140px_1fr] bg-panel px-[26px] py-[14px] text-xs uppercase tracking-[0.16em] text-sand max-sm:grid-cols-[1fr_auto]">
          <span>English</span>
          <span className="text-center max-sm:text-right">EGP</span>
          <span lang="ar" className="text-right text-sm tracking-normal normal-case max-sm:hidden">
            العربية
          </span>
        </div>

        {rows.map(({ product, variant }) => (
          <Link
            key={product.id}
            href={`/bread/${product.slug}`}
            // The design's rows are static text, but the checkout sends people
            // here to "add another loaf" — so each row has to lead somewhere.
            className="grid grid-cols-[1fr_140px_1fr] items-center border-t border-line-soft px-[26px] py-[18px] no-underline transition-colors hover:bg-panel hover:no-underline max-sm:grid-cols-[1fr_auto]"
          >
            <span className="font-serif text-[23px] text-ink">
              {variantName(product, selected, "en")}
            </span>
            <span className="text-center text-xl font-medium tabular-nums text-ink max-sm:text-right">
              {formatEgp(variant!.priceEgp)}
            </span>
            <span lang="ar" className="text-right text-lg text-body max-sm:hidden">
              {variantName(product, selected, "ar")}
            </span>
          </Link>
        ))}
      </div>

      <div className="mx-auto mt-[30px] flex max-w-[940px] items-center justify-between gap-4 rounded-[20px] bg-panel px-[26px] py-[22px] max-sm:flex-col max-sm:items-stretch max-sm:text-center">
        <p className="text-base text-body">
          Prices in EGP. Baked to order — allow {settings.leadTimeHours} hours.
        </p>
        <Link
          href="/order"
          className="shrink-0 rounded-full bg-dark px-[26px] py-[13px] text-[15px] font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
        >
          Start an order
        </Link>
      </div>
    </div>
  );
}
