"use client";

import { useActionState } from "react";
import { Field } from "@/components/order/Field";
import { updateSettings, type SettingsFormState } from "@/app/admin/settings/actions";

/**
 * The bakery's settings.
 *
 * Grouped by what the baker is actually deciding rather than by database
 * column. Anything left blank keeps showing as the design's orange [TBC]
 * marker on the public pages, so a half-filled form degrades honestly.
 */

export type SettingsValues = {
  leadTimeHours: number;
  minOrderEgp: number | null;
  walletNumber: string;
  instapayHandle: string;
  paymentNoteEn: string;
  paymentNoteAr: string;
  bakeDaysEn: string;
  bakeDaysAr: string;
  orderCutOffEn: string;
  orderCutOffAr: string;
  whatsappNumber: string;
  instagramHandle: string;
  facebookHandle: string;
  cityAreaEn: string;
  cityAreaAr: string;
  accentColor: string;
};

const INITIAL: SettingsFormState = { status: "idle", errors: {} };

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-admin border border-line bg-card p-6">
      <h2 className="font-serif text-[25px] text-ink">{title}</h2>
      <p className="mt-1 mb-5 text-base text-body">{description}</p>
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">{children}</div>
    </section>
  );
}

export function SettingsForm({ values }: { values: SettingsValues }) {
  const [state, formAction, pending] = useActionState(updateSettings, INITIAL);
  const e = state.errors;

  // noValidate below: the server is the authority on what's acceptable, and a
  // native browser tooltip would block submit without ever showing our styled,
  // announced error messages.
  return (
    <form action={formAction} noValidate className="grid gap-[22px]">
      <Section
        title="Payment"
        description="Where customers send money to confirm an order. These go straight into the WhatsApp message, so write them exactly as a customer should read them."
      >
        <Field id="walletNumber" label="Mobile wallet number" error={e.walletNumber}>
          {(p) => (
            <input
              {...p}
              name="walletNumber"
              type="text"
              inputMode="tel"
              defaultValue={values.walletNumber}
              placeholder="010 1234 5678"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="instapayHandle" label="InstaPay address" error={e.instapayHandle}>
          {(p) => (
            <input
              {...p}
              name="instapayHandle"
              type="text"
              defaultValue={values.instapayHandle}
              placeholder="shaymaa@instapay"
              disabled={pending}
            />
          )}
        </Field>

        <Field
          id="paymentNoteEn"
          label="Payment note shown to customers (English)"
          error={e.paymentNoteEn}
          className="col-span-2 max-sm:col-span-1"
        >
          {(p) => (
            <input
              {...p}
              name="paymentNoteEn"
              type="text"
              defaultValue={values.paymentNoteEn}
              placeholder="by wallet or InstaPay to confirm your order"
              disabled={pending}
            />
          )}
        </Field>

        <Field
          id="paymentNoteAr"
          label="Payment note (Arabic)"
          error={e.paymentNoteAr}
          className="col-span-2 max-sm:col-span-1"
        >
          {(p) => (
            <input
              {...p}
              name="paymentNoteAr"
              type="text"
              lang="ar"
              defaultValue={values.paymentNoteAr}
              disabled={pending}
            />
          )}
        </Field>
      </Section>

      <Section
        title="Ordering"
        description="How much notice you need, and when you bake. These drive the date picker at checkout and the FAQ."
      >
        <Field id="leadTimeHours" label="Notice needed (hours)" error={e.leadTimeHours}>
          {(p) => (
            <input
              {...p}
              name="leadTimeHours"
              type="number"
              min={12}
              max={168}
              step={12}
              defaultValue={values.leadTimeHours}
              disabled={pending}
            />
          )}
        </Field>

        <Field id="minOrderEgp" label="Minimum order (EGP, blank for none)" error={e.minOrderEgp}>
          {(p) => (
            <input
              {...p}
              name="minOrderEgp"
              type="number"
              min={0}
              step={10}
              defaultValue={values.minOrderEgp ?? ""}
              placeholder="No minimum"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="bakeDaysEn" label="Bake days (English)" error={e.bakeDaysEn}>
          {(p) => (
            <input
              {...p}
              name="bakeDaysEn"
              type="text"
              defaultValue={values.bakeDaysEn}
              placeholder="Thursdays & Sundays"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="bakeDaysAr" label="Bake days (Arabic)" error={e.bakeDaysAr}>
          {(p) => (
            <input
              {...p}
              name="bakeDaysAr"
              type="text"
              lang="ar"
              defaultValue={values.bakeDaysAr}
              disabled={pending}
            />
          )}
        </Field>

        <Field id="orderCutOffEn" label="Order cut-off (English)" error={e.orderCutOffEn}>
          {(p) => (
            <input
              {...p}
              name="orderCutOffEn"
              type="text"
              defaultValue={values.orderCutOffEn}
              placeholder="Wednesday 6pm"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="orderCutOffAr" label="Order cut-off (Arabic)" error={e.orderCutOffAr}>
          {(p) => (
            <input
              {...p}
              name="orderCutOffAr"
              type="text"
              lang="ar"
              defaultValue={values.orderCutOffAr}
              disabled={pending}
            />
          )}
        </Field>
      </Section>

      <Section
        title="Contact"
        description="Shown on the contact page. The WhatsApp number also becomes the link customers tap."
      >
        <Field id="whatsappNumber" label="WhatsApp number" error={e.whatsappNumber}>
          {(p) => (
            <input
              {...p}
              name="whatsappNumber"
              type="tel"
              inputMode="tel"
              defaultValue={values.whatsappNumber}
              placeholder="010 1234 5678"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="cityAreaEn" label="Based in (English)" error={e.cityAreaEn}>
          {(p) => (
            <input
              {...p}
              name="cityAreaEn"
              type="text"
              defaultValue={values.cityAreaEn}
              placeholder="Maadi, Cairo"
              disabled={pending}
            />
          )}
        </Field>

        <Field id="instagramHandle" label="Instagram handle" error={e.instagramHandle}>
          {(p) => (
            <input
              {...p}
              name="instagramHandle"
              type="text"
              defaultValue={values.instagramHandle}
              disabled={pending}
            />
          )}
        </Field>

        <Field id="facebookHandle" label="Facebook handle" error={e.facebookHandle}>
          {(p) => (
            <input
              {...p}
              name="facebookHandle"
              type="text"
              defaultValue={values.facebookHandle}
              disabled={pending}
            />
          )}
        </Field>

        <Field id="cityAreaAr" label="Based in (Arabic)" error={e.cityAreaAr}>
          {(p) => (
            <input
              {...p}
              name="cityAreaAr"
              type="text"
              lang="ar"
              defaultValue={values.cityAreaAr}
              disabled={pending}
            />
          )}
        </Field>

        <Field id="accentColor" label="Accent colour" error={e.accentColor}>
          {(p) => (
            <input
              {...p}
              name="accentColor"
              type="text"
              defaultValue={values.accentColor}
              placeholder="#b4643c"
              disabled={pending}
            />
          )}
        </Field>
      </Section>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-cta px-8 py-4 text-base font-medium text-[#2a2015] transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save settings"}
        </button>

        {state.message && (
          <p
            role="status"
            className={`text-[15px] ${state.status === "saved" ? "text-status-confirmed-fg" : "text-accent"}`}
          >
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
