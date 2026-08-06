"use client";

import { Field } from "./Field";
import { SLICING_ENABLED } from "@/lib/features";

export type OrderFormState = {
  customerName: string;
  customerPhone: string;
  wantedDate: string;
  slicing: "whole" | "sliced";
  notes: string;
  /** Honeypot — must stay empty. */
  website: string;
};

export const EMPTY_FORM: OrderFormState = {
  customerName: "",
  customerPhone: "",
  wantedDate: "",
  slicing: "whole",
  notes: "",
  website: "",
};

export function DetailsForm({
  value,
  errors,
  disabled,
  orderWindow,
  leadTimeHours,
  onChange,
}: {
  value: OrderFormState;
  errors: Record<string, string>;
  disabled: boolean;
  /** Earliest/latest acceptable dates, computed server-side from lead time. */
  orderWindow: { earliest: string; latest: string };
  leadTimeHours: number;
  onChange: <K extends keyof OrderFormState>(key: K, next: OrderFormState[K]) => void;
}) {
  return (
    <section className="mt-[22px] rounded-card border border-line bg-card p-[26px] max-md:p-5">
      <h2 className="mb-[18px] font-serif text-[26px] text-ink">Your details</h2>

      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field id="customerName" label="Name" error={errors.customerName}>
          {(props) => (
            <input
              {...props}
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Your full name"
              required
              disabled={disabled}
              value={value.customerName}
              onChange={(e) => onChange("customerName", e.target.value)}
            />
          )}
        </Field>

        <Field id="customerPhone" label="Phone / WhatsApp" error={errors.customerPhone}>
          {(props) => (
            <input
              {...props}
              type="tel"
              name="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="010 1234 5678"
              required
              disabled={disabled}
              value={value.customerPhone}
              onChange={(e) => onChange("customerPhone", e.target.value)}
            />
          )}
        </Field>

        <Field id="wantedDate" label="When would you like it?" error={errors.wantedDate}>
          {(props) => (
            <>
              {/*
                The design drew this as a text field with a "dd / mm" hint. A
                native date input is used instead: it can carry the lead-time
                window as real min/max, so an impossible date can't be typed in
                the first place.
              */}
              <input
                {...props}
                type="date"
                required
                disabled={disabled}
                min={orderWindow.earliest}
                max={orderWindow.latest}
                value={value.wantedDate}
                onChange={(e) => onChange("wantedDate", e.target.value)}
              />
              {!errors.wantedDate && (
                <span className="mt-[6px] block text-[13px] text-faint">
                  At least {leadTimeHours} hours ahead.
                </span>
              )}
            </>
          )}
        </Field>

        {SLICING_ENABLED && (
          <Field id="slicing" label="Slicing" error={errors.slicing}>
            {(props) => (
              <select
                {...props}
                disabled={disabled}
                value={value.slicing}
                onChange={(e) => onChange("slicing", e.target.value as OrderFormState["slicing"])}
              >
                <option value="whole">Whole loaves</option>
                <option value="sliced">Sliced</option>
              </select>
            )}
          </Field>
        )}

        <Field
          id="notes"
          label="Notes for the baker"
          error={errors.notes}
          className="col-span-2 max-sm:col-span-1"
        >
          {(props) => (
            <textarea
              {...props}
              rows={3}
              maxLength={1000}
              disabled={disabled}
              placeholder="Anything we should know about your order"
              className={`${props.className} resize-y`}
              value={value.notes}
              onChange={(e) => onChange("notes", e.target.value)}
            />
          )}
        </Field>
      </div>

      {/*
        Honeypot. Off-screen rather than display:none — some bots skip hidden
        fields but fill positioned ones. Never focusable, never announced,
        never autofilled.
      */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={value.website}
          onChange={(e) => onChange("website", e.target.value)}
        />
      </div>
    </section>
  );
}
