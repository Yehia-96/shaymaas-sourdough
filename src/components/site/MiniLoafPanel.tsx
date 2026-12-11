import Link from "next/link";
import { flavoursPhrase } from "@/lib/catalogue";
import { formatEgp } from "@/lib/format";
import { variantFor, type ProductDto } from "@/lib/products";

/**
 * Cream mini-loaf panel from the homepage.
 *
 * Display-only, exactly as designed — the tiles are a price teaser, not a
 * picker. Minis are added to the basket from the product page, where the
 * Large/Mini size pills live. (The prototype couldn't actually do this because
 * its basket was keyed by product; ours is keyed by variant.)
 */
export function MiniLoafPanel({ products }: { products: ProductDto[] }) {
  const minis = products
    .map((p) => ({ product: p, variant: variantFor(p, "mini") }))
    .filter((row): row is { product: ProductDto; variant: NonNullable<typeof row.variant> } =>
      Boolean(row.variant),
    );

  if (minis.length === 0) return null;

  // "all six flavours" while every loaf comes as a mini; "in four flavours"
  // once some only come large.
  const everyLoafHasAMini = minis.length > 1 && minis.length === products.length;

  const prices = minis.map((m) => m.variant.priceEgp);
  const from = Math.min(...prices);
  const to = Math.max(...prices);

  return (
    <section className="mx-11 mt-10 grid grid-cols-[1.1fr_1fr] items-center gap-10 rounded-panel bg-panel p-10 max-lg:grid-cols-1 max-md:mx-4 max-md:p-6">
      <div>
        <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-accent">
          First time tasting?
        </p>
        <h2 className="mt-[14px] mb-3 font-serif text-panel leading-[1.15] text-ink">
          Try a mini loaf — <span className="tabular-nums">{formatEgp(from)}</span> to{" "}
          <span className="tabular-nums">{formatEgp(to)}</span> EGP.
        </h2>
        <p className="mb-[10px] text-[17px] leading-[1.7] text-body">
          400–500 g, {everyLoafHasAMini ? "all" : "in"} {flavoursPhrase(minis.length)}. The
          perfect size to taste before ordering a full loaf.
        </p>
        <p lang="ar" className="text-base leading-[1.9] text-muted">
          جرّب الميني لوف قبل طلب الرغيف الكبير
        </p>
        <Link
          href="/price-list"
          className="mt-[18px] inline-block rounded-full border border-line-button px-6 py-3 text-[15px] text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
        >
          See all mini prices
        </Link>
      </div>

      <ul className="grid grid-cols-2 gap-[10px] text-[15px] max-sm:grid-cols-1">
        {minis.map(({ product, variant }) => (
          <li
            key={product.id}
            className="flex items-center justify-between gap-3 rounded-tile-sm border border-line bg-card px-4 py-[13px]"
          >
            <span className="text-body">{product.nameEn.replace(/ Sourdough$/, "")}</span>
            <b className="font-medium tabular-nums text-ink">{formatEgp(variant.priceEgp)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
