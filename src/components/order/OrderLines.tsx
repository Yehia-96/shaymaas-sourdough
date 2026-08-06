"use client";

import Image from "next/image";
import Link from "next/link";
import { QtyStepper } from "@/components/site/QtyStepper";
import { useBasket, type BasketLine } from "@/components/basket/BasketProvider";
import { formatEgp, SIZE_LABEL } from "@/lib/format";

/**
 * The order table. Columns follow the design: thumb | loaf | size | quantity |
 * EGP.
 *
 * `readOnly` drops the steppers and the "add another" row — used after
 * submission, where the lines become a record of what was ordered rather than
 * something still editable.
 */

const GRID =
  "grid grid-cols-[72px_1fr_130px_160px_90px] items-center gap-4 " +
  "max-md:grid-cols-[56px_1fr_auto] max-md:gap-3";

export function OrderLines({
  lines,
  readOnly = false,
}: {
  lines: BasketLine[];
  readOnly?: boolean;
}) {
  const { remove } = useBasket();

  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <div
        className={`${GRID} bg-panel px-[22px] py-4 text-xs uppercase tracking-[0.14em] text-sand max-md:hidden`}
      >
        <span className="sr-only">Photo</span>
        <span>Loaf</span>
        <span>Size</span>
        <span>Quantity</span>
        <span className="text-right">EGP</span>
      </div>

      {lines.map((line) => (
        <div key={line.variantId} className={`${GRID} border-t border-line-soft px-[22px] py-4`}>
          <div className="relative h-14 overflow-hidden rounded-xl bg-panel max-md:row-span-2">
            {line.imageUrl && (
              <Image
                src={line.imageUrl}
                alt=""
                fill
                sizes="72px"
                className="object-cover"
              />
            )}
          </div>

          <div>
            <p className="font-serif text-[21px] text-ink">{line.nameEn}</p>
            <p lang="ar" className="text-sm text-faint">
              {line.nameAr}
            </p>
            {/* Size is its own column on desktop; fold it inline on narrow screens. */}
            <p className="hidden text-sm text-body max-md:block">
              {SIZE_LABEL[line.size].en} · {SIZE_LABEL[line.size].grams}
            </p>
          </div>

          <span className="text-[15px] text-body max-md:hidden">{SIZE_LABEL[line.size].en}</span>

          {readOnly ? (
            <span className="text-[15px] text-body max-md:text-right">
              × <span className="tabular-nums">{line.quantity}</span>
            </span>
          ) : (
            <div className="flex flex-col items-start gap-1 max-md:col-start-3 max-md:items-end">
              <QtyStepper
                variant={line}
                label={`${line.nameEn}, ${SIZE_LABEL[line.size].en.toLowerCase()}`}
              />
              <button
                type="button"
                onClick={() => remove(line.variantId)}
                className="inline-flex items-center text-[13px] text-faint underline-offset-2 hover:text-accent hover:underline max-md:min-h-11"
              >
                Remove
              </button>
            </div>
          )}

          <span className="text-right text-[17px] font-medium tabular-nums text-ink max-md:col-span-3">
            {formatEgp(line.priceEgp * line.quantity)}
          </span>
        </div>
      ))}

      {!readOnly && (
        <Link
          href="/price-list"
          className="block border-t border-line-soft px-[22px] py-4 text-[15px] text-accent no-underline hover:bg-panel hover:no-underline"
        >
          + Add another loaf from the price list
        </Link>
      )}
    </div>
  );
}
