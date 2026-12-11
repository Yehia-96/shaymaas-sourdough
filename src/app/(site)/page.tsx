import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { catalogueSummary } from "@/lib/catalogue";
import { getProducts } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { ProductCard } from "@/components/site/ProductCard";
import { MiniLoafPanel } from "@/components/site/MiniLoafPanel";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Screen 1 — Home.
 *
 * Server-rendered: the catalogue, photography and copy are all HTML by the
 * time the browser sees them, which is what makes this page indexable and fast
 * on a mobile connection. The only client JavaScript on the page is the
 * quantity steppers and the sticky bar.
 */

// The catalogue only changes when the baker edits it.
export const revalidate = 300;

type Note = { title: string; body: string; ar: string; href?: string };

/**
 * The design has three bordered notes. The slicing one only appears while
 * slicing is on offer — promising something a customer has no way to ask for
 * is worse than one fewer note, so the row drops to two.
 */
const NOTES: Note[] = [
  ...(SLICING_ENABLED
    ? [
        {
          title: "Sliced upon request",
          body: "Tell us at checkout and we'll slice before wrapping — no charge.",
          ar: "تقطيع عند الطلب",
        },
      ]
    : []),
  {
    title: "Custom orders",
    body: "Gatherings, gifts and cafés. Send us what you need and we'll quote.",
    ar: "طلبات خاصة",
    href: "/custom-orders",
  },
  {
    title: "Keeping it fresh",
    body: "Cut-side down for 3 days, or slice and freeze for a month.",
    ar: "الحفاظ على الطزاجة",
  },
];

export default async function HomePage() {
  const [products, settings] = await Promise.all([getProducts(), getSettings()]);
  // Null when nothing is on sale; the sentence is then left out.
  const summary = catalogueSummary(products);

  return (
    <>
      {/* Hero */}
      <section className="grid grid-cols-2 items-center gap-12 bg-linear-to-b from-panel to-page px-11 pt-16 pb-14 max-lg:grid-cols-1 max-md:px-5 max-md:pt-10">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-badge px-4 py-2 text-[13px] font-medium text-accent-hover">
            Baked to order · please allow {settings.leadTimeHours} hours
          </p>
          <h1 className="mt-[22px] mb-[18px] font-serif text-hero font-normal tracking-[-0.015em] text-ink">
            Warm sourdough,
            <br />
            naturally better.
          </h1>
          <p className="mb-3 max-w-[460px] text-[18px] leading-[1.7] text-pretty text-body">
            Slow-fermented for 24–48 hours, shaped by hand, baked in small batches with no
            commercial yeast.
            {summary && ` ${summary}${SLICING_ENABLED ? ", sliced upon request." : "."}`}
          </p>
          <p lang="ar" className="max-w-[460px] text-base leading-[1.9] text-muted">
            مخمّر طبيعياً لمدة ٢٤–٤٨ ساعة · يدوي الصنع · بدون خميرة فورية
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/order"
              className="rounded-full bg-dark px-[30px] py-4 text-base font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
            >
              Start an order
            </Link>
            <Link
              href="/price-list"
              className="rounded-full border border-line-button px-[30px] py-4 text-base text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
            >
              See the price list
            </Link>
          </div>
        </div>

        <div className="relative h-[440px] overflow-hidden rounded-panel max-md:h-[280px]">
          <Image
            src="/images/hero-classic.jpg"
            alt="A freshly baked classic sourdough loaf"
            fill
            sizes="(max-width: 1024px) 100vw, 45vw"
            // Above the fold and the largest element on the page — this is the
            // LCP image, so it must not be lazy-loaded.
            priority
            className="object-cover"
          />
        </div>
      </section>

      {/* Large loaves */}
      <section>
        <div className="flex items-end justify-between gap-4 px-11 pt-3 max-md:px-5">
          <h2 className="font-serif text-section-sm font-normal text-ink">Large loaves</h2>
          <p className="text-[15px] text-faint max-sm:hidden">
            800–1000 g · tap a loaf for details
          </p>
        </div>

        <div className="grid grid-cols-3 gap-[22px] px-11 pt-[26px] pb-2 max-lg:grid-cols-2 max-sm:grid-cols-1 max-md:px-5">
          {products.map((product, i) => (
            <ProductCard key={product.id} product={product} priority={i < 3} />
          ))}
        </div>
      </section>

      <MiniLoafPanel products={products} />

      {/* Notes */}
      <section
        className={`grid gap-[22px] px-11 pt-10 pb-14 max-md:grid-cols-1 max-md:px-5 ${
          NOTES.length === 3 ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {NOTES.map((note) => {
          const heading = (
            <>
              <h3 className="font-serif text-[22px] text-ink">{note.title}</h3>
              <p lang="ar" className="mt-1 text-[14px] text-faint">
                {note.ar}
              </p>
              <p className="mt-2 text-[15px] leading-[1.6] text-body">{note.body}</p>
            </>
          );
          return (
            <div key={note.title} className="border-t-2 border-ink pt-4">
              {note.href ? (
                <Link
                  href={note.href as Route}
                  className="block no-underline hover:no-underline"
                >
                  {heading}
                </Link>
              ) : (
                heading
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
