import Image from "next/image";
import Link from "next/link";
import { QtyStepper } from "./QtyStepper";
import { formatEgp } from "@/lib/format";
import { primaryImage, variantFor, type ProductDto } from "@/lib/products";

/**
 * Large-loaf card from the homepage grid.
 *
 * Server component: only the stepper inside it is interactive, so the card's
 * markup and photography ship as HTML and never enter the client bundle.
 */
export function ProductCard({ product, priority = false }: { product: ProductDto; priority?: boolean }) {
  const variant = variantFor(product, "large");
  const image = primaryImage(product);

  // A product with no active large variant shouldn't render a broken price.
  if (!variant) return null;

  return (
    <article className="overflow-hidden rounded-card border border-line bg-card transition-colors hover:border-line-button">
      <Link href={`/bread/${product.slug}`} className="block no-underline hover:no-underline">
        <div className="relative h-[200px]">
          {image && (
            <Image
              src={image.url}
              alt={image.alt}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              priority={priority}
              className="object-cover"
            />
          )}
        </div>
      </Link>

      <div className="p-5">
        <Link href={`/bread/${product.slug}`} className="no-underline hover:no-underline">
          <h3 className="font-serif text-card text-ink">{product.nameEn}</h3>
          <p lang="ar" className="mt-1 text-[15px] text-faint">
            {product.nameAr}
          </p>
        </Link>

        <div className="mt-[18px] flex items-center justify-between gap-3">
          <span className="text-xl font-medium text-ink">
            <span className="tabular-nums">{formatEgp(variant.priceEgp)}</span>{" "}
            <span className="text-[13px] text-faint">EGP</span>
          </span>
          <QtyStepper
            label={`${product.nameEn}, large`}
            variant={{
              variantId: variant.id,
              productSlug: product.slug,
              nameEn: product.nameEn,
              nameAr: product.nameAr,
              size: "large",
              priceEgp: variant.priceEgp,
              imageUrl: image?.url ?? "",
            }}
          />
        </div>
      </div>
    </article>
  );
}
