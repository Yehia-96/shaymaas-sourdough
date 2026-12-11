import { getSettings, isTbc } from "@/lib/settings";
import { getProducts, primaryImage } from "@/lib/products";
import { socialLinks } from "@/lib/socials";
import { whatsappLink } from "@/lib/whatsapp";
import { BasketProvider, type CatalogueVariant } from "@/components/basket/BasketProvider";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { StickyOrderBar } from "./StickyOrderBar";

/**
 * Customer-facing chrome: nav, basket, sticky order bar, footer.
 *
 * A component rather than only a layout, because the root `not-found.tsx`
 * needs it too — an unmatched URL is handled above the `(site)` group, so it
 * can't inherit that group's layout.
 */

/** Opening line for a chat started from the site. */
const WHATSAPP_GREETING = "Hi Shaymaa! I'd like to ask about your sourdough.";

export async function SiteChrome({ children }: { children: React.ReactNode }) {
  const [settings, products] = await Promise.all([getSettings(), getProducts()]);

  // What's on sale right now, so a basket saved in the browser can be
  // brought up to date with the baker's latest prices and photos.
  const catalogue: CatalogueVariant[] = products.flatMap((product) => {
    const imageUrl = primaryImage(product)?.url ?? "";
    return product.variants.map((variant) => ({
      variantId: variant.id,
      productSlug: product.slug,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      size: variant.size,
      priceEgp: variant.priceEgp,
      imageUrl,
    }));
  });

  const whatsappUrl = isTbc(settings.whatsappNumber)
    ? null
    : whatsappLink(settings.whatsappNumber, WHATSAPP_GREETING);

  return (
    <BasketProvider catalogue={catalogue}>
      <div className="flex min-h-screen flex-col bg-page">
        <Header />
        <main className="flex-1">{children}</main>
        <StickyOrderBar leadTimeHours={settings.leadTimeHours} />
        <Footer socials={socialLinks(settings)} whatsappUrl={whatsappUrl} />
      </div>
    </BasketProvider>
  );
}
