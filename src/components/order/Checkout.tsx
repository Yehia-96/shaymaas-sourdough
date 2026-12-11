"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useBasket, toOrderItems, type BasketLine } from "@/components/basket/BasketProvider";
import { OrderLines } from "./OrderLines";
import { DetailsForm, EMPTY_FORM, type OrderFormState } from "./DetailsForm";
import { SummaryCard } from "./SummaryCard";
import { dateOnly } from "@/lib/dates";
import { formatWantedDate } from "@/lib/format";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Screen 4 — checkout.
 *
 * Posts to /api/orders, which is the single source of truth for money: this
 * component sends variant ids and quantities, and displays the total the
 * server sends back.
 */

type Success = {
  reference: string;
  totalEgp: number;
  lines: BasketLine[];
  wantedDate: string;
  slicing: OrderFormState["slicing"];
};

/** Order the fields appear in, so focus lands on the first real problem. */
const FIELD_ORDER = ["customerName", "customerPhone", "wantedDate", "slicing", "notes"] as const;

/**
 * `crypto.randomUUID` needs a secure context, so it's absent over plain HTTP.
 * The server validates this as a UUID, so the fallback has to be a real v4.
 */
function uuidV4(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Shown when loaves in a saved basket have since been taken off sale — they're
 * removed on load, and quietly losing them would look like a bug.
 */
function UnavailableNotice() {
  const { unavailable, dismissUnavailable } = useBasket();
  if (unavailable.length === 0) return null;

  const names = unavailable.map((line) =>
    line.nameEn ? `${line.size === "mini" ? "Mini " : ""}${line.nameEn}` : "A loaf",
  );
  const one = names.length === 1;

  return (
    <div
      role="status"
      className="mb-6 flex items-start justify-between gap-4 rounded-tile-sm bg-status-new-bg px-5 py-4 text-[15px] leading-[1.6] text-status-new-fg"
    >
      <p>
        {names.join(", ")} {one ? "is" : "are"} no longer available, so we&rsquo;ve taken{" "}
        {one ? "it" : "them"} out of your basket.
      </p>
      <button
        type="button"
        onClick={dismissUnavailable}
        className="shrink-0 underline-offset-2 hover:underline max-md:min-h-11"
      >
        OK
      </button>
    </div>
  );
}

export function Checkout({
  leadTimeHours,
  orderWindow,
  paymentNote,
}: {
  leadTimeHours: number;
  orderWindow: { earliest: string; latest: string };
  paymentNote: string;
}) {
  const { lines, count, totalEgp, clear, ready, slicing, setSlicing } = useBasket();

  const [form, setForm] = useState<OrderFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "submitting">("idle");
  const [success, setSuccess] = useState<Success | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // `status` is state, so two clicks in the same tick both read "idle" and both
  // fire. A ref updates synchronously, so the second one is stopped.
  const inFlight = useRef(false);

  // One idempotency key per checkout attempt, reused across retries. If two
  // requests do escape, the server's unique index collapses them into one order.
  const submissionId = useRef<string>("");
  if (!submissionId.current) submissionId.current = uuidV4();

  function update<K extends keyof OrderFormState>(key: K, next: OrderFormState[K]) {
    // Slicing is shared with the product page's pills rather than owned here,
    // so it round-trips through the basket context.
    if (key === "slicing") setSlicing(next as OrderFormState["slicing"]);
    setForm((f) => ({ ...f, [key]: next }));
    // Clear the error as soon as they start fixing it.
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  }

  // Move focus to the first field the server rejected.
  useEffect(() => {
    const firstBad = FIELD_ORDER.find((key) => errors[key]);
    if (firstBad) document.getElementById(firstBad)?.focus();
  }, [errors]);

  // Announce the confirmation to screen readers and put it in view.
  useEffect(() => {
    if (success) headingRef.current?.focus();
  }, [success]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current || count === 0) return;

    inFlight.current = true;
    setStatus("submitting");
    setErrors({});
    setGeneralError(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId: submissionId.current,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          wantedDate: form.wantedDate,
          slicing,
          notes: form.notes,
          locale: "en",
          website: form.website,
          // Ids and quantities only — never a price.
          items: toOrderItems(lines),
        }),
      });

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const fields: Record<string, string> = body?.fields ?? {};
        setErrors(fields);
        // When the problem is attached to a field, that field says so and gets
        // focus — repeating the same sentence by the button just reads as a
        // second, different error. Point at the fields instead.
        const hasFieldErrors = FIELD_ORDER.some((key) => fields[key]);
        setGeneralError(
          hasFieldErrors
            ? "Please check the highlighted fields above."
            : (body?.error ??
                (response.status === 429
                  ? "Too many requests just now. Please try again in a few minutes."
                  : "Something went wrong sending your request. Please try again.")),
        );
        return;
      }

      setSuccess({
        reference: body.reference,
        totalEgp: body.totalEgp,
        lines,
        wantedDate: form.wantedDate,
        slicing,
      });
      clear();
    } catch {
      setGeneralError(
        "We couldn't reach the bakery. Check your connection and try again — nothing has been sent.",
      );
    } finally {
      inFlight.current = false;
      setStatus("idle");
    }
  }

  // --- confirmation --------------------------------------------------------
  if (success) {
    return (
      <div className="px-11 pt-12 pb-16 max-md:px-5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mb-[6px] font-serif text-section font-normal text-ink outline-none"
        >
          Request sent
        </h1>
        <p className="mb-8 text-base text-body">
          Reference <b className="font-mono text-ink">{success.reference}</b> · for{" "}
          {formatWantedDate(dateOnly(success.wantedDate))}
          {SLICING_ENABLED && ` · ${success.slicing === "sliced" ? "sliced" : "whole loaves"}`}
        </p>

        <div className="grid grid-cols-[1.35fr_1fr] items-start gap-[34px] max-lg:grid-cols-1">
          <div>
            <OrderLines lines={success.lines} readOnly />
            <div className="mt-[22px] rounded-card border border-line bg-card p-[26px] max-md:p-5">
              <h2 className="font-serif text-[26px] text-ink">What happens next</h2>
              <p className="mt-3 text-base leading-[1.7] text-body">
                Nothing has been charged. Shaymaa will message you on WhatsApp to confirm the
                loaves, the collection time and how you&rsquo;d like to pay. If you need to change
                anything, reply to that message.
              </p>
              <Link
                href="/"
                className="mt-6 inline-block rounded-full border border-line-button px-6 py-3 text-[15px] text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
              >
                ← Back home
              </Link>
            </div>
          </div>

          <SummaryCard
            loafCount={success.lines.reduce((n, l) => n + l.quantity, 0)}
            totalEgp={success.totalEgp}
            leadTimeHours={leadTimeHours}
            paymentNote={paymentNote}
            status="idle"
            generalError={null}
            success={success}
          />
        </div>
      </div>
    );
  }

  // --- empty basket --------------------------------------------------------
  // Not in the design — the prototype's basket was seeded non-empty and could
  // never reach this state. A real one can.
  if (ready && count === 0) {
    return (
      <div className="mx-auto max-w-xl px-11 py-20 text-center max-md:px-5">
        <div className="text-left">
          <UnavailableNotice />
        </div>
        <h1 className="font-serif text-section font-normal text-ink">Your basket is empty</h1>
        <p lang="ar" className="mt-2 text-xl text-faint">
          سلة الطلبات فارغة
        </p>
        <p className="mt-5 text-[17px] leading-[1.7] text-body">
          Pick a loaf or two and they&rsquo;ll show up here.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/price-list"
            className="rounded-full bg-dark px-[30px] py-4 text-base font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
          >
            See the price list
          </Link>
          <Link
            href="/"
            className="rounded-full border border-line-button px-[30px] py-4 text-base text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
          >
            Browse the loaves
          </Link>
        </div>
      </div>
    );
  }

  // --- checkout ------------------------------------------------------------
  return (
    <div className="px-11 pt-12 pb-16 max-md:px-5">
      <h1 className="mb-[6px] font-serif text-section font-normal text-ink">Your order</h1>
      <p className="mb-8 text-base text-body">
        Pick your loaves and tell us when you&rsquo;d like them. We&rsquo;ll confirm on WhatsApp
        before we bake.
      </p>

      <UnavailableNotice />

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-[1.35fr_1fr] items-start gap-[34px] max-lg:grid-cols-1">
          <div>
            {ready ? (
              <OrderLines lines={lines} />
            ) : (
              // Basket lives in localStorage, so it isn't known until after
              // hydration. Hold the space rather than flashing an empty table.
              <div
                className="h-40 rounded-card border border-line bg-card"
                aria-hidden
              />
            )}

            <DetailsForm
              value={{ ...form, slicing }}
              errors={errors}
              disabled={status === "submitting"}
              orderWindow={orderWindow}
              leadTimeHours={leadTimeHours}
              onChange={update}
            />
          </div>

          <SummaryCard
            loafCount={count}
            totalEgp={totalEgp}
            leadTimeHours={leadTimeHours}
            paymentNote={paymentNote}
            status={status}
            generalError={generalError}
            success={null}
          />
        </div>
      </form>
    </div>
  );
}
