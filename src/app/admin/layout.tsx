import type { Metadata, Viewport } from "next";

/**
 * Admin chrome — deliberately almost nothing.
 *
 * The customer nav, basket and sticky order bar have no business here. Each
 * admin page paints its own `bg-admin`; this just guarantees the background
 * reaches the bottom of short pages like the login screen.
 *
 * The metadata makes the admin installable on a phone's Home Screen as
 * "Orders" (public/admin.webmanifest). On an iPhone that's what allows
 * new-order alerts at all.
 */
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "Orders", statusBarStyle: "default" },
  icons: { icon: "/admin-icons/icon-192.png", apple: "/admin-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#fbf8f3",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-admin">{children}</div>;
}
