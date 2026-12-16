import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getQueue, getStats, getBakeSheet, isQueueTab, type QueueTab } from "@/lib/admin";
import { formatEgp, formatWantedDate } from "@/lib/format";
import { pulse } from "@/lib/pulse";
import { alertsSetup } from "@/lib/push";
import { QueueTable } from "@/components/admin/QueueTable";
import { AdminNav } from "@/components/admin/AdminNav";
import { LiveOrders } from "@/components/admin/LiveOrders";
import { AlertsPanel } from "@/components/admin/AlertsPanel";

/**
 * Screen 8 — bakery dashboard.
 *
 * Server-rendered per request and never cached: it shows live order state and
 * customer contact details.
 */

export const metadata: Metadata = {
  title: "Bakery dashboard",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const TABS: { value: QueueTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New requests" },
  { value: "confirmed", label: "Confirmed" },
];

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  // The middleware only checked that a cookie exists. This is the real check.
  const admin = await requireAdmin();

  const { tab: rawTab } = await searchParams;
  const tab: QueueTab = isQueueTab(rawTab) ? rawTab : "all";

  // Read before the orders, so one that lands meanwhile still gets a banner.
  const liveFrom = pulse().cursor();
  const [stats, rows, alerts] = await Promise.all([getStats(), getQueue(tab), alertsSetup()]);
  const bakeSheet = await getBakeSheet(stats.nextBakeDate);

  const cards = [
    { label: "New requests", value: String(stats.newRequests) },
    { label: "Confirmed for next bake", value: String(stats.confirmedForNextBake) },
    { label: "Loaves to bake", value: String(stats.loavesToBake) },
    {
      label: "Value",
      value: formatEgp(stats.pipelineValueEgp),
      unit: "EGP",
    },
  ];

  return (
    <>
      <AdminNav current="orders" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <div className="mb-[18px] flex items-end justify-between gap-4 max-md:flex-col max-md:items-start">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sand">Internal · order requests</p>
            <h1 className="mt-2 font-serif text-[42px] font-normal text-ink">Bakery dashboard</h1>
          </div>
          <p className="text-[15px] text-muted">Signed in as {admin.displayName}</p>
        </div>

        <LiveOrders start={liveFrom} />

        <div className="mb-[26px] grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
          {cards.map((card) => (
            <div key={card.label} className="rounded-[20px] border border-line bg-card p-5">
              <p className="text-sm text-muted">{card.label}</p>
              <p className="mt-1 font-serif text-[38px] text-ink tabular-nums">
                {card.value}
                {card.unit && <span className="ml-1 text-lg text-muted">{card.unit}</span>}
              </p>
            </div>
          ))}
        </div>

        <div className="mb-[18px] flex flex-wrap gap-2 text-[15px]">
          {TABS.map((t) => {
            const selected = t.value === tab;
            return (
              <Link
                key={t.value}
                href={t.value === "all" ? "/admin" : `/admin?tab=${t.value}`}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={`rounded-full px-5 py-[10px] no-underline transition-colors hover:no-underline ${
                  selected
                    ? "bg-dark text-page"
                    : "border border-line-strong text-body hover:border-accent hover:text-accent"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </div>

        <QueueTable rows={rows} />
        <p className="mt-3 text-[14px] leading-[1.6] text-muted">
          Phone numbers are masked in this list. Open an order to see the full number, notes and slicing, and to message
          the customer on WhatsApp.
        </p>

        <div className="mt-[22px] grid grid-cols-2 gap-4 max-lg:grid-cols-1">
          <section className="rounded-admin border border-line bg-card p-6">
            <h2 className="mb-[14px] font-serif text-[25px] text-ink">
              Bake sheet
              {stats.nextBakeDate && ` — ${formatWantedDate(stats.nextBakeDate)}`}
            </h2>
            {bakeSheet.length === 0 ? (
              <p className="text-base text-body">
                Nothing confirmed yet. Confirm a request and the loaves to bake appear here.
              </p>
            ) : (
              <>
                {bakeSheet.map((line, i) => (
                  <div
                    key={line.label}
                    className={`flex justify-between gap-4 py-[9px] text-base text-body ${
                      i < bakeSheet.length - 1 ? "border-b border-line-soft" : ""
                    }`}
                  >
                    <span>{line.label}</span>
                    <span className="tabular-nums">{line.quantity}</span>
                  </div>
                ))}
                <div className="mt-3 flex justify-between border-t-2 border-ink pt-3 text-base font-medium text-ink">
                  <span>Total loaves</span>
                  <span className="tabular-nums">
                    {bakeSheet.reduce((n, l) => n + l.quantity, 0)}
                  </span>
                </div>
              </>
            )}
          </section>

          <AlertsPanel publicKey={alerts.publicKey} devices={alerts.devices} />
        </div>
      </div>
    </>
  );
}
