/**
 * Admin chrome — deliberately almost nothing.
 *
 * The dashboard carries its own header ("Signed in as … · back to site · sign
 * out"), and the customer nav, basket and sticky order bar have no business
 * here. Each admin page paints its own `bg-admin`; this just guarantees the
 * background reaches the bottom of short pages like the login screen.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-admin">{children}</div>;
}
