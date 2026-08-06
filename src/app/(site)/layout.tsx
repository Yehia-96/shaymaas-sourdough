import { SiteChrome } from "@/components/site/SiteChrome";

/**
 * Customer-facing routes.
 *
 * `(site)` is a route group — it shapes the layout tree without appearing in
 * any URL, so `/price-list` stays `/price-list`. Its purpose is to keep the
 * basket, nav and sticky order bar off the admin screens, which have their own
 * header and no business showing a customer basket.
 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
