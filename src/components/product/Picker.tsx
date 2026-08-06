"use client";

import Link from "next/link";
import { useState } from "react";
import type { LoafSize } from "@prisma/client";
import { Stepper } from "@/components/site/Stepper";
import { useBasket, type Slicing } from "@/components/basket/BasketProvider";
import { formatEgp, SIZE_LABEL } from "@/lib/format";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Size + slicing + quantity, and the button that commits them.
 *
 * This is the only place a *mini* loaf can enter the basket — the homepage
 * cards are large-only and the mini panel is a price teaser. That's why the
 * basket is keyed by variant rather than by product.
 */

const MAX_PER_LINE = 20; // matches the server-side cap

type Variant = { id: string; size: LoafSize; priceEgp: number };

export function Picker({
  product,
  variants,
  imageUrl,
}: {
  product: { slug: string; nameEn: string; nameAr: string };
  variants: Variant[];
  imageUrl: string;
}) {
  const { adjust, quantityOf, slicing, setSlicing, ready } = useBasket();

  const [sizeChoice, setSizeChoice] = useState<LoafSize>(variants[0]?.size ?? "large");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState<number | null>(null);

  const variant = variants.find((v) => v.size === sizeChoice) ?? variants[0];
  if (!variant) return null;

  const inBasket = quantityOf(variant.id);
  const room = MAX_PER_LINE - inBasket;
  const atLimit = room <= 0;

  function choose(size: LoafSize) {
    setSizeChoice(size);
    setQuantity(1);
    setAdded(null);
  }

  function addToOrder() {
    if (!variant || atLimit) return;
    const amount = Math.min(quantity, room);
    adjust(
      {
        variantId: variant.id,
        productSlug: product.slug,
        nameEn: product.nameEn,
        nameAr: product.nameAr,
        size: variant.size,
        priceEgp: variant.priceEgp,
        imageUrl,
      },
      amount,
    );
    setAdded(inBasket + amount);
    setQuantity(1);
  }

  return (
    <>
      <h2 className="mt-7 text-sm uppercase tracking-[0.14em] text-sand">Size</h2>
      <div role="radiogroup" aria-label="Size" className="mt-3 flex flex-wrap gap-[10px]">
        {variants.map((v) => {
          const isSelected = v.size === sizeChoice;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => choose(v.size)}
              // Always border-2: the design draws unselected at 1px, which
              // would shift the row by a pixel every time you switch.
              className={`rounded-tile border-2 px-5 py-[14px] text-left transition-colors ${
                isSelected
                  ? "border-ink bg-panel"
                  : "border-line-strong hover:border-line-button"
              }`}
            >
              <b className="font-medium text-ink">{SIZE_LABEL[v.size].en}</b>{" "}
              <span className="text-body">
                {SIZE_LABEL[v.size].grams} · <span className="tabular-nums">{formatEgp(v.priceEgp)}</span> EGP
              </span>
            </button>
          );
        })}
      </div>

      {SLICING_ENABLED && (
        <>
      <h2 className="mt-6 text-sm uppercase tracking-[0.14em] text-sand">Slicing</h2>
      <div role="radiogroup" aria-label="Slicing" className="mt-3 flex flex-wrap gap-[10px] text-base">
        {(
          [
            ["whole", "Whole loaf"],
            ["sliced", "Sliced"],
          ] as [Slicing, string][]
        ).map(([value, label]) => {
          const isSelected = slicing === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setSlicing(value)}
              // The design separates these only by background, which is nearly
              // invisible against the page. Given the handoff's own rule that a
              // selected pill reads as a 2px dark border, use that here too.
              className={`rounded-full border-2 px-5 py-[10px] transition-colors ${
                isSelected
                  ? "border-ink bg-panel text-ink"
                  : "border-line-strong text-body hover:border-line-button"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
          <p className="mt-2 text-sm text-faint">
            Free of charge, and applies to the whole order.
          </p>
        </>
      )}

      <div className="mt-7 flex flex-wrap items-center gap-[14px]">
        <Stepper
          value={quantity}
          onChange={setQuantity}
          label={`${product.nameEn}, ${SIZE_LABEL[variant.size].en.toLowerCase()}`}
          size="lg"
          min={1}
          max={Math.max(1, room)}
          disabled={!ready || atLimit}
        />
        <button
          type="button"
          onClick={addToOrder}
          disabled={!ready || atLimit}
          className="rounded-full bg-dark px-8 py-4 text-base font-medium text-page transition-colors hover:bg-dark-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-dark"
        >
          Add to order
        </button>
      </div>

      <p role="status" aria-live="polite" className="mt-3 min-h-6 text-[15px] text-body">
        {atLimit ? (
          <span className="text-accent">
            That&rsquo;s {MAX_PER_LINE} {SIZE_LABEL[variant.size].en.toLowerCase()} loaves — the most
            we can take in one order. <Link href="/custom-orders">Ask about a custom order</Link>.
          </span>
        ) : added !== null ? (
          <>
            Added — <span className="tabular-nums">{added}</span>{" "}
            {SIZE_LABEL[variant.size].en.toLowerCase()} in your basket.{" "}
            <Link href="/order">Review order →</Link>
          </>
        ) : null}
      </p>
    </>
  );
}
