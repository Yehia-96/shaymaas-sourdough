"use client";

import { formatEgp } from "@/lib/format";
import { isTbc } from "@/lib/settings";

/**
 * Sticky summary. Bread total and Total are separate rows in the design even
 * though they're equal in v1 — that's the seam a v2 delivery fee slots into,
 * so it stays.
 *
 * The money here is indicative. The server reprices every submission from the
 * database, and the total shown on success is the one it returned.
 */
export function SummaryCard({
  loafCount,
  totalEgp,
  leadTimeHours,
  paymentNote,
  status,
  generalError,
  success,
}: {
  loafCount: number;
  totalEgp: number;
  leadTimeHours: number;
  paymentNote: string;
  status: "idle" | "submitting";
  generalError: string | null;
  success: { reference: string; totalEgp: number } | null;
}) {
  return (
    <aside className="sticky top-[100px] rounded-card border border-line bg-panel p-[26px] max-lg:static max-md:p-5">
      <h2 className="mb-4 font-serif text-[26px] text-ink">Summary</h2>

      <div className="flex justify-between py-[9px] text-base text-body">
        <span>Loaves</span>
        <span className="tabular-nums">{loafCount}</span>
      </div>
      <div className="flex justify-between border-b border-line-panel py-[9px] text-base text-body">
        <span>Bread total</span>
        <span className="tabular-nums">{formatEgp(totalEgp)} EGP</span>
      </div>
      <div className="flex justify-between pt-4 text-xl font-medium text-ink">
        <span>Total</span>
        <span className="tabular-nums">{formatEgp(success?.totalEgp ?? totalEgp)} EGP</span>
      </div>

      <p className="my-[14px] mb-[18px] text-sm leading-[1.6] text-muted">
        Baked to order — we need {leadTimeHours} hours&rsquo; notice. We&rsquo;ll agree collection
        and payment with you on WhatsApp{" "}
        {isTbc(paymentNote) ? <span className="tbc">[confirm methods]</span> : paymentNote}.
      </p>

      {success ? (
        <div
          role="status"
          className="rounded-tile-sm bg-card p-[14px] text-[15px] leading-[1.6] text-[#4a6b46]"
        >
          Thanks — we&rsquo;ll confirm on WhatsApp within a few hours.
          <span className="mt-2 block text-muted">
            Your reference is{" "}
            <b className="font-mono text-ink">{success.reference}</b>.
          </span>
        </div>
      ) : (
        <>
          {/* Submits the surrounding <form>, so Enter in any field works too. */}
          <button
            type="submit"
            disabled={status === "submitting" || loafCount === 0}
            className="block w-full rounded-full bg-cta px-6 py-4 text-center text-base font-medium text-[#2a2015] transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-cta"
          >
            {status === "submitting" ? "Sending…" : "Send order request"}
          </button>

          {generalError && (
            <p role="alert" className="mt-[14px] text-[15px] leading-[1.6] text-accent">
              {generalError}
            </p>
          )}
        </>
      )}
    </aside>
  );
}
