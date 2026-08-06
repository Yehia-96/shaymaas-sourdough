import Link from "next/link";

const LINKS = [
  { href: "/price-list", label: "Price list" },
  { href: "/faq", label: "Ordering & FAQ" },
  { href: "/custom-orders", label: "Custom orders" },
  { href: "/contact", label: "Contact" },
] as const;

export function Footer({ instagramHandle }: { instagramHandle: string }) {
  return (
    <footer className="flex items-center justify-between gap-6 border-t border-line bg-panel px-11 py-[34px] text-[15px] text-muted max-md:flex-col max-md:items-start max-md:px-5">
      <div className="font-serif text-[21px] text-ink">
        Shaymaa&rsquo;s Sourdough — <span className="italic">naturally better</span>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="text-muted no-underline hover:text-accent">
            {l.label}
          </Link>
        ))}
        <a
          href={`https://instagram.com/${instagramHandle}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted no-underline hover:text-accent"
        >
          @{instagramHandle}
        </a>
        {/* Behind login in production — see README, "Not built yet". */}
        <Link href="/admin" className="text-accent no-underline hover:text-accent-hover">
          Admin
        </Link>
      </div>
    </footer>
  );
}
