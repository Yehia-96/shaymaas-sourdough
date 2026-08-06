import { getSettings } from "@/lib/settings";
import { BasketProvider } from "@/components/basket/BasketProvider";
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
export async function SiteChrome({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();

  return (
    <BasketProvider>
      <div className="flex min-h-screen flex-col bg-page">
        <Header />
        <main className="flex-1">{children}</main>
        <StickyOrderBar leadTimeHours={settings.leadTimeHours} />
        <Footer instagramHandle={settings.instagramHandle} />
      </div>
    </BasketProvider>
  );
}
