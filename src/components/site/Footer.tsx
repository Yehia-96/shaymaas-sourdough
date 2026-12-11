import Link from "next/link";
import type { SocialLink } from "@/lib/socials";

const LINKS = [
  { href: "/price-list", label: "Price list" },
  { href: "/faq", label: "Ordering & FAQ" },
  { href: "/custom-orders", label: "Custom orders" },
  { href: "/contact", label: "Contact" },
] as const;

/**
 * Social profiles and WhatsApp come from /admin/settings; any left blank there
 * simply don't appear.
 */
export function Footer({ socials, whatsappUrl }: { socials: SocialLink[]; whatsappUrl: string | null }) {
  const elsewhere = [
    ...socials.map((s) => ({ key: s.platform, name: s.name, url: s.url, title: `${s.name} ${s.label}` })),
    ...(whatsappUrl
      ? [{ key: "whatsapp", name: "WhatsApp", url: whatsappUrl, title: "Message us on WhatsApp" }]
      : []),
  ];

  return (
    <footer className="flex items-center justify-between gap-6 border-t border-line bg-panel px-11 py-[34px] text-[15px] text-muted max-md:flex-col max-md:items-start max-md:px-5">
      <div className="font-serif text-[21px] text-ink">
        Shaymaa&rsquo;s Sourdough — <span className="italic">naturally better</span>
      </div>
      <div className="flex flex-col items-end gap-3 max-md:items-start">
        <div className="flex flex-wrap items-center gap-6">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="text-muted no-underline hover:text-accent">
              {l.label}
            </Link>
          ))}
          {/* Behind login in production — see README, "Not built yet". */}
          <Link href="/admin" className="text-accent no-underline hover:text-accent-hover">
            Admin
          </Link>
        </div>

        {elsewhere.length > 0 && (
          <ul aria-label="Find us elsewhere" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {elsewhere.map((link) => (
              <li key={link.key}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.title}
                  className="text-muted no-underline hover:text-accent"
                >
                  {link.name}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </footer>
  );
}
