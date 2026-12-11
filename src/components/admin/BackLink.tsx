import type { Route } from "next";
import Link from "next/link";

/** "← Back to …" at the top of the admin's inner pages. */
export function BackLink({ href, children }: { href: Route; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-[22px] inline-flex items-center text-[15px] text-faint no-underline hover:text-accent hover:no-underline max-md:min-h-11"
    >
      {children}
    </Link>
  );
}
