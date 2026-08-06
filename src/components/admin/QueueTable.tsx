import Link from "next/link";
import { formatEgp, formatWantedDate } from "@/lib/format";
import { setOrderStatus, setCustomRequestStatus } from "@/app/admin/actions";
import type { QueueRow } from "@/lib/admin";

/**
 * The order table. Rows are orders *or* custom requests — the design mixes
 * them — so each row branches on `kind` for its value column and its action.
 */

const GRID =
  "grid grid-cols-[88px_1.1fr_1.5fr_130px_110px_190px] items-center gap-4 " +
  "max-lg:grid-cols-[80px_1fr_110px_150px] max-md:grid-cols-1 max-md:gap-2";

function StatusPill({ children, tone }: { children: React.ReactNode; tone: "new" | "done" | "muted" }) {
  const styles = {
    new: "bg-status-new-bg text-status-new-fg",
    done: "bg-status-confirmed-bg text-status-confirmed-fg",
    muted: "bg-panel text-muted",
  }[tone];
  return (
    <span className={`rounded-full px-[14px] py-[7px] text-[13px] font-medium ${styles}`}>
      {children}
    </span>
  );
}

const ORDER_TONE: Record<string, "new" | "done" | "muted"> = {
  new: "new",
  confirmed: "done",
  baked: "done",
  collected: "muted",
  cancelled: "muted",
};

export function QueueTable({ rows }: { rows: QueueRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-admin border border-line bg-card p-10 text-center">
        <p className="font-serif text-card text-ink">Nothing here yet</p>
        <p className="mt-2 text-base text-body">
          New order requests appear here as soon as customers send them.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-admin border border-line bg-card">
      <div
        className={`${GRID} bg-panel px-6 py-[14px] text-xs uppercase tracking-[0.14em] text-sand max-md:hidden`}
      >
        <span>Order</span>
        <span>Customer</span>
        <span className="max-lg:hidden">Items</span>
        <span>Wanted</span>
        <span className="text-right">EGP</span>
        <span className="text-right">Status</span>
      </div>

      {rows.map((row) => (
        <div key={`${row.kind}-${row.id}`} className={`${GRID} border-t border-line-soft px-6 py-[18px]`}>
          {/* The reference is the way into the detail view, where the full
              phone number and the WhatsApp button live. */}
          <Link
            href={row.kind === "order" ? `/admin/orders/${row.id}` : `/admin/custom/${row.id}`}
            className="font-mono text-sm text-muted no-underline hover:text-accent hover:underline"
          >
            {row.reference}
          </Link>

          <div>
            <p className="text-[17px] text-ink">{row.customerName}</p>
            <p className="font-mono text-[13px] text-sand">{row.maskedPhone}</p>
          </div>

          <p className="text-[15px] text-body max-lg:hidden">{row.summary}</p>

          <span className="text-[15px] text-body">{formatWantedDate(row.date)}</span>

          <span className="text-right text-[17px] font-medium tabular-nums text-ink max-md:text-left">
            {row.kind === "order" ? (
              formatEgp(row.totalEgp)
            ) : row.quoteEgp !== null ? (
              formatEgp(row.quoteEgp)
            ) : (
              // Unpriced custom request — the design shows the word, not a number.
              <span className="text-base font-normal text-sand">quote</span>
            )}
          </span>

          <div className="flex items-center justify-end gap-2 max-md:justify-start">
            {row.kind === "order" ? (
              <>
                <StatusPill tone={ORDER_TONE[row.status] ?? "muted"}>
                  {row.status === "new" ? "New" : row.status}
                </StatusPill>
                {/* Kept from the design: confirming in one click from the list
                    is the fast path once she's already agreed it on WhatsApp.
                    The reference links through to the order for everything
                    else. */}
                {row.status === "new" && (
                  <form action={setOrderStatus}>
                    <input type="hidden" name="orderId" value={row.id} />
                    <input type="hidden" name="status" value="confirmed" />
                    <button
                      type="submit"
                      className="rounded-full border border-line-strong px-[14px] py-[7px] text-[13px] text-body transition-colors hover:border-accent hover:text-accent"
                    >
                      Confirm
                    </button>
                  </form>
                )}
                {row.status === "confirmed" && (
                  <form action={setOrderStatus}>
                    <input type="hidden" name="orderId" value={row.id} />
                    <input type="hidden" name="status" value="baked" />
                    <button
                      type="submit"
                      className="rounded-full border border-line-strong px-[14px] py-[7px] text-[13px] text-body transition-colors hover:border-accent hover:text-accent"
                    >
                      Mark baked
                    </button>
                  </form>
                )}
              </>
            ) : (
              <>
                <StatusPill tone={row.status === "new" ? "new" : "done"}>
                  {row.status === "new" ? "New" : row.status}
                </StatusPill>
                <Link
                  href={`/admin/custom/${row.id}`}
                  className="rounded-full border border-line-strong px-[14px] py-[7px] text-[13px] text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
                >
                  Reply
                </Link>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Quote + status form on the custom request detail page. */
export function CustomRequestActions({
  requestId,
  quoteEgp,
}: {
  requestId: string;
  quoteEgp: number | null;
}) {
  return (
    <form action={setCustomRequestStatus} className="mt-6 grid gap-4">
      <input type="hidden" name="requestId" value={requestId} />
      <label className="block text-sm text-body">
        Quote (EGP)
        <input
          type="number"
          name="quoteEgp"
          min={0}
          step={10}
          defaultValue={quoteEgp ?? ""}
          placeholder="e.g. 1200"
          className="mt-[7px] block w-full max-w-[220px] rounded-input border border-line-strong bg-page px-[15px] py-[13px] font-sans text-base text-ink"
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          name="status"
          value="quoted"
          className="rounded-full bg-dark px-7 py-3 text-[15px] font-medium text-page transition-colors hover:bg-dark-hover"
        >
          Save quote
        </button>
        <button
          type="submit"
          name="status"
          value="accepted"
          className="rounded-full border border-line-strong px-7 py-3 text-[15px] text-body transition-colors hover:border-accent hover:text-accent"
        >
          Mark accepted
        </button>
        <button
          type="submit"
          name="status"
          value="declined"
          className="rounded-full border border-line-strong px-7 py-3 text-[15px] text-body transition-colors hover:border-accent hover:text-accent"
        >
          Decline
        </button>
      </div>
    </form>
  );
}
