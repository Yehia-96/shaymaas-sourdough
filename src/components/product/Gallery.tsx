"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Main photo plus thumbnail strip. The design shows four thumbnails with the
 * selected one outlined in the accent colour.
 *
 * Most products don't have four photos — two of the six are still standing in
 * with another loaf's picture — so the strip renders however many exist and
 * disappears entirely when there's only one.
 */
export function Gallery({
  images,
  productName,
}: {
  images: { url: string; alt: string }[];
  productName: string;
}) {
  const [selected, setSelected] = useState(0);

  if (images.length === 0) {
    return <div className="h-[520px] rounded-[26px] bg-panel max-md:h-[320px]" />;
  }

  const main = images[Math.min(selected, images.length - 1)]!;

  return (
    <div>
      <div className="relative h-[520px] overflow-hidden rounded-[26px] bg-panel max-md:h-[320px]">
        <Image
          key={main.url}
          src={main.url}
          alt={main.alt}
          fill
          sizes="(max-width: 1024px) 100vw, 52vw"
          // Largest element above the fold on this page.
          priority
          className="object-cover"
        />
      </div>

      {images.length > 1 && (
        <div
          role="group"
          aria-label={`More photos of ${productName}`}
          className="mt-3 grid grid-cols-4 gap-[10px]"
        >
          {images.map((image, i) => (
            <button
              key={image.url}
              type="button"
              onClick={() => setSelected(i)}
              aria-label={`Show photo ${i + 1} of ${images.length}`}
              aria-current={i === selected}
              className={`relative h-[84px] overflow-hidden rounded-tile-sm bg-panel transition-[outline-color] ${
                i === selected
                  ? "outline-2 outline-offset-2 outline-accent"
                  : "outline-2 outline-offset-2 outline-transparent hover:outline-line-button"
              }`}
            >
              <Image src={image.url} alt="" fill sizes="120px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
