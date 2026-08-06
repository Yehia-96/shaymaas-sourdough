import { NotFoundContent } from "@/components/site/NotFoundContent";

/** Boundary for `notFound()` thrown inside the site routes — e.g. an unknown
 *  product slug. Picks up the chrome from this group's layout. */
export default function SiteNotFound() {
  return <NotFoundContent />;
}
