import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { cairoDateString } from "@/lib/dates";
import { formatEgp } from "@/lib/format";
import { describeRange, resolveRange, summarizeMoney, type MoneySummary } from "@/lib/money";
import { loadMoney } from "@/lib/money-data";
import { AdminNav } from "@/components/admin/AdminNav";
import { MoneyRangePicker } from "@/components/admin/MoneyRangePicker";
import { EarningsChart } from "@/components/admin/EarningsChart";
import { LoafTakings } from "@/components/admin/LoafTakings";

export const metadata: Metadata = {
  title: "Money",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * What the bakery earned over any date range: paid orders by bake date, plus
 * accepted custom orders. The sums and what counts are in src/lib/money.ts.
 */
export default async function MoneyPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();

  const params = await searchParams;
  const range = resolveRange({ range: first(params.range), from: first(params.from), to: first(params.to) }, cairoDateString());
  const { orders, customs } = await loadMoney(range);
  const summary = summarizeMoney(range, orders, customs);

  return (
    <>
      <AdminNav current="money" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <div className="mx-auto max-w-[1100px]">
          <p className="text-xs uppercase tracking-[0.2em] text-sand">Internal</p>
          <h1 className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink">Money</h1>
          <p className="mb-7 max-w-[640px] text-base leading-[1.7] text-body">
            What you&rsquo;ve earned, counted by bake date. An order counts once you&rsquo;ve confirmed it (paid), and
            accepted custom orders count at their quoted price. Cancelled orders never count.
          </p>

          <MoneyRangePicker range={range} />
          {range.problem && (
            <p role="alert" className="mt-4 text-[15px] text-accent">
              {range.problem}
            </p>
          )}

          <Headline summary={summary} dates={describeRange(range)} />
          <Figures summary={summary} />

          <div className="mt-[22px] grid gap-[22px]">
            <EarningsChart summary={summary} />
            <LoafTakings summary={summary} />
          </div>
        </div>
      </div>
    </>
  );
}

/** The one number the page leads with. */
function Headline({ summary, dates }: { summary: MoneySummary; dates: string }) {
  const custom = summary.custom.orders > 0 ? ` and ${plural(summary.custom.orders, "custom order", "custom orders")}` : "";
  return (
    <section aria-label="Earned" className="mt-7 rounded-admin border border-line bg-card p-6">
      <p className="text-[15px] text-muted">Earned · {dates}</p>
      <p className="mt-1 font-sans text-[56px] leading-[1.1] font-semibold text-ink max-sm:text-[44px]">
        {formatEgp(summary.earnedEgp)} <span className="text-[24px] font-normal text-muted">EGP</span>
      </p>
      <p className="mt-2 text-[15px] text-body">
        {summary.paidOrders === 0 && summary.custom.orders === 0
          ? "Nothing paid in these dates."
          : `From ${plural(summary.paidOrders, "paid order", "paid orders")}${custom}.`}
      </p>
    </section>
  );
}

function Figures({ summary }: { summary: MoneySummary }) {
  const tiles = [
    { label: "Paid orders", value: String(summary.paidOrders), note: "Confirmed, baked or collected" },
    { label: "Loaves sold", value: String(summary.loaves), note: "In paid orders" },
    {
      label: "Average order",
      value: summary.averageOrderEgp === null ? "–" : `${formatEgp(summary.averageOrderEgp)} EGP`,
      note: "Per paid order, custom orders aside",
    },
    {
      label: "Waiting for payment",
      value: `${formatEgp(summary.awaiting.totalEgp)} EGP`,
      note:
        summary.awaiting.orders === 0
          ? "No new orders waiting"
          : `${plural(summary.awaiting.orders, "new order", "new orders")}, not counted above`,
    },
  ];

  return (
    <div className="mt-4 grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-[20px] border border-line bg-card p-5">
          <p className="text-sm text-muted">{tile.label}</p>
          <p className="mt-1 font-sans text-[30px] font-semibold text-ink">{tile.value}</p>
          <p className="mt-1 text-[13px] text-muted">{tile.note}</p>
        </div>
      ))}
    </div>
  );
}
