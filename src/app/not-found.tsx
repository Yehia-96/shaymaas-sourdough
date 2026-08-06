import { SiteChrome } from "@/components/site/SiteChrome";
import { NotFoundContent } from "@/components/site/NotFoundContent";

/**
 * Global 404, for URLs that match no route at all.
 *
 * This sits above the `(site)` group, so it can't inherit that layout — it
 * wraps the chrome itself. Without this, an unknown URL falls through to
 * Next's default 404 with none of the site's design.
 */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundContent />
    </SiteChrome>
  );
}
