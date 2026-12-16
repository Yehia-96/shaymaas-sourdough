import { formatEgp } from "@/lib/format";
import type { MoneySummary } from "@/lib/money";
import { CHART_COLOUR } from "./EarningsChart";

/**
 * What each loaf brought in, biggest first: a name, a bar and the amount per
 * row, the bars on one baseline so they compare at a glance.
 */
export function LoafTakings({ summary }: { summary: MoneySummary }) {
  const rows = summary.byLoaf;
  const max = Math.max(0, ...rows.map((row) => row.earnedEgp));

  return (
    <section aria-labelledby="loaves-title" className="rounded-admin border border-line bg-card p-6">
      <h2 id="loaves-title" className="font-serif text-[25px] text-ink">
        By loaf
      </h2>
      <p className="mt-1 text-[15px] text-body">What each loaf brought in from paid orders, in EGP.</p>

      {rows.length === 0 ? (
        <p className="mt-5 text-base text-body">No loaves were sold in these dates.</p>
      ) : (
        <ul className="mt-5 grid gap-4">
          {rows.map((row) => (
            <li key={row.name} className="grid grid-cols-[minmax(0,200px)_1fr] items-center gap-4 max-sm:grid-cols-1 max-sm:gap-1">
              <div>
                <p className="text-[15px] text-ink">{row.name}</p>
                <p className="text-[13px] text-muted">
                  {row.loaves} {row.loaves === 1 ? "loaf" : "loaves"}
                </p>
              </div>
              {/* The padding keeps room for the amount after the longest bar. */}
              <div className="flex items-center pr-20">
                <span
                  aria-hidden
                  className="block h-3 shrink-0 rounded-r-[4px]"
                  style={{ width: `${max > 0 ? (row.earnedEgp / max) * 100 : 0}%`, backgroundColor: CHART_COLOUR }}
                />
                <span className="ml-2 shrink-0 text-[15px] whitespace-nowrap text-ink tabular-nums">{formatEgp(row.earnedEgp)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {summary.extrasEgp > 0 && (
        <p className="mt-5 text-[14px] text-muted">Plus {formatEgp(summary.extrasEgp)} EGP for delivery and extras.</p>
      )}
    </section>
  );
}
