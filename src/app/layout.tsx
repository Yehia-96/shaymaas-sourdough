import type { Metadata, Viewport } from "next";
import { Newsreader, Outfit, Noto_Naskh_Arabic, IBM_Plex_Mono } from "next/font/google";
import { catalogueSummary } from "@/lib/catalogue";
import { getProducts } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";

// Self-hosted at build time by next/font — no runtime request to Google, which
// matters on the mobile connections most of this traffic arrives on.
const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-outfit",
  display: "swap",
});

const naskh = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "600"],
  variable: "--font-naskh",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-plex-mono",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  // "Six flavours, two sizes", counted from what's on sale so it follows the
  // admin's edits. Product saves revalidate the whole layout, so this does too.
  // Null when nothing is on sale, and then simply left out.
  const summary = catalogueSummary(await getProducts());
  const lead = "Slow-fermented sourdough, shaped by hand and baked in small batches with no commercial yeast.";

  return {
    // Turns the relative OG image path into an absolute URL. Set
    // NEXT_PUBLIC_SITE_URL in the deployment environment; see lib/site-url.ts
    // for why it isn't read directly here.
    metadataBase: new URL(SITE_URL),
    title: {
      default: "Shaymaa's Sourdough — naturally better",
      template: "%s · Shaymaa's Sourdough",
    },
    description: summary ? `${lead} ${summary}, baked to order.` : `${lead} Baked to order.`,
    openGraph: {
      title: "Shaymaa's Sourdough",
      description: `Slow-fermented sourdough, baked to order.${summary ? ` ${summary}.` : ""}`,
      images: ["/images/hero-classic.jpg"],
      type: "website",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#fff8ee",
};

/**
 * Document shell only — fonts, the accent token, and <body>.
 *
 * The customer chrome (nav, basket, sticky order bar, footer) lives in the
 * `(site)` group's layout, not here, so it doesn't render over the admin
 * screens. `(site)` is a route group: it shapes the layout tree without
 * appearing in any URL.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();

  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${outfit.variable} ${naskh.variable} ${plexMono.variable}`}
      // The accent the client is still choosing between, applied at request
      // time rather than compiled in.
      style={{ "--color-accent": settings.accentColor } as React.CSSProperties}
    >
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
