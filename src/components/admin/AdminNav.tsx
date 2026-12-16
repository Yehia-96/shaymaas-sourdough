import type { Route } from "next";
import Link from "next/link";
import { signOut } from "@/app/admin/actions";

/**
 * The admin's menu, at the top of every admin page but the login screen:
 * Orders (the dashboard) is always one tap away.
 *
 * Each page renders it rather than the admin layout, because Next keeps a
 * layout as it was while moving between its pages, so a menu there could
 * linger on the login screen after signing out.
 */

export type AdminArea = "orders" | "money" | "products" | "settings";

const LINKS: { area: AdminArea; href: Route; label: string }[] = [
  { area: "orders", href: "/admin", label: "Orders" },
  { area: "money", href: "/admin/money", label: "Money" },
  { area: "products", href: "/admin/products", label: "Products" },
  { area: "settings", href: "/admin/settings", label: "Settings" },
];

export function AdminNav({ current }: { current?: AdminArea }) {
  return (
    <nav aria-label="Admin" className="border-b border-line bg-card px-11 max-md:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
        <ul className="flex flex-wrap items-center gap-2 max-sm:gap-1">
          {LINKS.map((link) => {
            const here = link.area === current;
            return (
              <li key={link.area}>
                <Link
                  href={link.href}
                  aria-current={here ? "page" : undefined}
                  className={`inline-flex items-center rounded-full px-4 py-2 text-[15px] no-underline transition-colors hover:no-underline max-md:min-h-11 max-sm:px-3 ${
                    here ? "bg-dark text-page" : "text-body hover:bg-panel hover:text-accent"
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-2 text-[15px]">
          <Link href="/" className="text-accent max-md:inline-flex max-md:min-h-11 max-md:items-center">
            View site
          </Link>
          <span aria-hidden className="text-muted">
            ·
          </span>
          <form action={signOut}>
            <button type="submit" className="text-accent hover:underline max-md:min-h-11">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
