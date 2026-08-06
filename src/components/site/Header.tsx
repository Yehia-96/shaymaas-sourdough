"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/components/basket/BasketProvider";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/price-list", label: "Price list" },
  { href: "/custom-orders", label: "Custom orders" },
  { href: "/faq", label: "Ordering & FAQ" },
  { href: "/contact", label: "Contact" },
] as const;

export function Header() {
  const pathname = usePathname();
  const { count, ready } = useBasket();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-6 border-b border-line bg-panel px-11 py-[18px] max-md:px-5">
      <Link href="/" className="leading-none no-underline hover:no-underline">
        <span className="font-serif text-[25px] text-ink">
          Shaymaa&rsquo;s <span className="text-accent">Sourdough</span>
        </span>
        <span className="mt-1 block text-[11px] uppercase tracking-[0.24em] text-sand">
          Naturally better
        </span>
      </Link>

      <nav className="flex items-center gap-[26px] text-base text-body max-lg:gap-4 max-md:hidden">
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`border-b-2 pb-[3px] no-underline transition-colors hover:no-underline ${
                active ? "border-accent text-ink" : "border-transparent text-body hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          );
        })}

        {/* Arabic UI is a v2 item; the switch is present but inert, as in the
            prototype. Marked disabled rather than left as a live-looking link. */}
        <button
          type="button"
          disabled
          title="Arabic site coming soon"
          lang="ar"
          className="cursor-not-allowed text-[15px] text-sand"
        >
          العربية
        </button>

        <Link
          href="/order"
          className="rounded-full bg-accent px-[22px] py-[11px] font-medium text-white no-underline transition-colors hover:bg-accent-hover hover:no-underline"
        >
          Basket · <span className="tabular-nums">{ready ? count : 0}</span>
        </Link>
      </nav>

      {/* Mobile: the full menu is undesigned, so surface the basket only. */}
      <Link
        href="/order"
        className="hidden rounded-full bg-accent px-5 py-[11px] font-medium text-white no-underline max-md:block"
      >
        Basket · <span className="tabular-nums">{ready ? count : 0}</span>
      </Link>
    </header>
  );
}
