import { formatEgp } from "@/lib/format";
import { axisLabel, axisTicks, type MoneyPeriod, type MoneySummary } from "@/lib/money";

/**
 * Earnings over time as columns: one per month, or per bake day for a range
 * of a month or less. One series, so one colour and no legend; the biggest
 * column carries its value, and each column shows the rest on hover or
 * keyboard focus. The same numbers are in the table underneath.
 *
 * Server-rendered: the hover details are CSS, so there's no script to load.
 */

/**
 * The bars' colour: the site's terracotta, checked against the white card
 * (contrast above 3:1). Fixed rather than the accent from Settings, so a pale
 * accent can't fade the chart.
 */
export const CHART_COLOUR = "#b4643c";

const PLOT_HEIGHT = 220;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function describeCounts(period: MoneyPeriod): string {
  const orders = plural(period.paidOrders, "order", "orders");
  return period.customOrders > 0 ? `${orders} and ${plural(period.customOrders, "custom order", "custom orders")}` : orders;
}

export function EarningsChart({ summary }: { summary: MoneySummary }) {
  const { periods, grouping } = summary;
  const max = Math.max(0, ...periods.map((period) => period.earnedEgp));
  const title = grouping === "month" ? "Earned each month" : "Earned each bake day";

  return (
    <figure aria-labelledby="earned-title" className="rounded-admin border border-line bg-card p-6">
      <figcaption>
        <h2 id="earned-title" className="font-serif text-[25px] text-ink">
          {title}
        </h2>
        <p className="mt-1 text-[15px] leading-[1.6] text-body">
          EGP from paid orders and accepted custom orders, by bake date.
          {max > 0 && periods.length > 1 && " Point at a bar, or tab to it, for its details."}
        </p>
      </figcaption>

      {max === 0 ? (
        <p className="mt-5 text-base text-body">Nothing was earned in these dates.</p>
      ) : periods.length === 1 ? (
        // One bar makes a poor chart; the total above already says it.
        <p className="mt-5 text-base text-body">
          All of it on {periods[0].label}: {formatEgp(periods[0].earnedEgp)} EGP from {describeCounts(periods[0])}.
        </p>
      ) : (
        <>
          <Plot periods={periods} max={max} />
          <TableView summary={summary} />
        </>
      )}
    </figure>
  );
}

function Plot({ periods, max }: { periods: MoneyPeriod[]; max: number }) {
  const ticks = axisTicks(max);
  const top = ticks[ticks.length - 1];
  const peak = periods.find((period) => period.earnedEgp === max);
  // Axis labels thinned so they never collide: at most 12 across, 4 on a phone.
  const every = Math.ceil(periods.length / 12);
  const everyOnPhone = Math.ceil(periods.length / 4);
  const at = (value: number) => `${(value / top) * 100}%`;

  return (
    <div className="mt-8 grid grid-cols-[auto_1fr] gap-x-3">
      <div aria-hidden className="relative" style={{ height: PLOT_HEIGHT }}>
        {/* Unseen, but gives the column the width of its widest number, so the numbers stay inside the card. */}
        <span className="invisible block text-[12px] tabular-nums">{axisLabel(top, top)}</span>
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 translate-y-1/2 text-[12px] text-muted tabular-nums" style={{ bottom: at(tick) }}>
            {axisLabel(tick, top)}
          </span>
        ))}
      </div>

      <div className="relative" style={{ height: PLOT_HEIGHT }}>
        {ticks.map((tick) => (
          <div key={tick} aria-hidden className={`absolute inset-x-0 h-px ${tick === 0 ? "bg-line-strong" : "bg-line-soft"}`} style={{ bottom: at(tick) }} />
        ))}
        <ol className="absolute inset-0 flex items-end" aria-label="Earned per period">
          {periods.map((period, i) => (
            <Column
              key={period.key}
              period={period}
              height={at(period.earnedEgp)}
              isPeak={period === peak}
              edge={i === 0 ? "start" : i === periods.length - 1 ? "end" : "middle"}
            />
          ))}
        </ol>
      </div>

      <div />
      <ol aria-hidden className="mt-2 flex">
        {periods.map((period, i) => (
          <li key={period.key} className={`flex-1 truncate text-center text-[12px] text-muted ${i % everyOnPhone === 0 ? "" : "max-sm:invisible"}`}>
            {i % every === 0 ? period.shortLabel : ""}
          </li>
        ))}
      </ol>
    </div>
  );
}

const TOOLTIP_SIDE = { start: "left-0", middle: "left-1/2 -translate-x-1/2", end: "right-0" } as const;

/** One period: the bar, and the whole slot as the target for hover and focus. */
function Column(props: { period: MoneyPeriod; height: string; isPeak: boolean; edge: keyof typeof TOOLTIP_SIDE }) {
  const { period, height, isPeak, edge } = props;
  const amount = `${formatEgp(period.earnedEgp)} EGP`;

  return (
    <li tabIndex={0} className="group relative flex h-full flex-1 items-end justify-center px-[2px] outline-none focus-visible:bg-panel">
      <span className="sr-only">{`${period.label}: ${amount} from ${describeCounts(period)}`}</span>
      {period.earnedEgp > 0 && (
        <span
          aria-hidden
          className="block w-full max-w-[24px] rounded-t-[4px] transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
          style={{ height, backgroundColor: CHART_COLOUR }}
        />
      )}
      {isPeak && (
        <span aria-hidden className="absolute text-[12px] font-medium text-body tabular-nums group-hover:invisible group-focus-visible:invisible" style={{ bottom: `calc(${height} + 4px)` }}>
          {formatEgp(period.earnedEgp)}
        </span>
      )}
      <span
        aria-hidden
        className={`pointer-events-none absolute z-10 hidden w-max max-w-[220px] rounded-tile bg-dark px-3 py-2 text-[13px] leading-[1.5] text-page group-hover:block group-focus-visible:block ${TOOLTIP_SIDE[edge]}`}
        style={{ bottom: `calc(${height} + 8px)` }}
      >
        <span className="block text-[15px] font-medium">{amount}</span>
        <span className="block opacity-80">
          {period.label} · {describeCounts(period)}
        </span>
      </span>
    </li>
  );
}

function TableView({ summary }: { summary: MoneySummary }) {
  const cell = "py-2 text-right tabular-nums";
  return (
    <details className="mt-6">
      <summary className="cursor-pointer text-[15px] text-accent max-md:min-h-11">Show these numbers as a table</summary>
      <table className="mt-3 w-full text-[15px] text-body">
        <thead>
          <tr className="text-sm text-muted">
            <th scope="col" className="py-2 text-left font-normal">
              {summary.grouping === "month" ? "Month" : "Bake day"}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Paid orders
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Custom orders
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Earned (EGP)
            </th>
          </tr>
        </thead>
        <tbody>
          {summary.periods.map((period) => (
            <tr key={period.key} className="border-t border-line-soft">
              <th scope="row" className="py-2 text-left font-normal">
                {period.label}
              </th>
              <td className={cell}>{period.paidOrders}</td>
              <td className={cell}>{period.customOrders}</td>
              <td className={`${cell} text-ink`}>{formatEgp(period.earnedEgp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
