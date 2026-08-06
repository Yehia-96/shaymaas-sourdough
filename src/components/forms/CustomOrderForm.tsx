"use client";

import { useState } from "react";
import { Field } from "@/components/order/Field";
import { useFormPost } from "./useFormPost";

const FIELDS = ["name", "phone", "occasion", "dateNeeded", "message"] as const;

const OCCASIONS = [
  ["gathering", "Gathering"],
  ["gift", "Gift"],
  ["cafe", "Café / wholesale"],
  ["other", "Something else"],
] as const;

export function CustomOrderForm({
  orderWindow,
  leadTimeHours,
}: {
  orderWindow: { earliest: string; latest: string };
  leadTimeHours: number;
}) {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    occasion: "gathering",
    dateNeeded: "",
    message: "",
    website: "",
  });
  const { status, errors, generalError, result, submit, clearFieldError } = useFormPost<{
    reference: string;
  }>("/api/custom-requests", FIELDS);

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    clearFieldError(key);
  }

  if (result) {
    return (
      <div role="status" className="rounded-card border border-line bg-card p-[26px] max-md:p-5">
        <h2 className="font-serif text-[26px] text-ink">Request sent</h2>
        <p className="mt-2 text-base text-body">
          Reference <b className="font-mono text-ink">{result.reference}</b>
        </p>
        <p className="mt-3 text-base leading-[1.7] text-body">
          Nothing is confirmed or charged yet. Shaymaa will look at what you need and come back on
          WhatsApp with a plan and a price.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit({ ...form, locale: "en" });
      }}
      className="rounded-card border border-line bg-card p-[26px] max-md:p-5"
    >
      <h2 className="mb-[18px] font-serif text-[26px] text-ink">Request a custom order</h2>

      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field id="name" label="Name" error={errors.name}>
          {(props) => (
            <input
              {...props}
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              required
              disabled={status === "submitting"}
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
            />
          )}
        </Field>

        <Field id="phone" label="Phone / WhatsApp" error={errors.phone}>
          {(props) => (
            <input
              {...props}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="010 1234 5678"
              required
              disabled={status === "submitting"}
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
            />
          )}
        </Field>

        <Field id="occasion" label="Occasion" error={errors.occasion}>
          {(props) => (
            <select
              {...props}
              disabled={status === "submitting"}
              value={form.occasion}
              onChange={(e) => update("occasion", e.target.value)}
            >
              {OCCASIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field id="dateNeeded" label="Date needed" error={errors.dateNeeded}>
          {(props) => (
            <>
              <input
                {...props}
                type="date"
                required
                disabled={status === "submitting"}
                // Custom work needs at least as much notice as a normal bake.
                min={orderWindow.earliest}
                max={orderWindow.latest}
                value={form.dateNeeded}
                onChange={(e) => update("dateNeeded", e.target.value)}
              />
              {!errors.dateNeeded && (
                <span className="mt-[6px] block text-[13px] text-faint">
                  At least {leadTimeHours} hours ahead.
                </span>
              )}
            </>
          )}
        </Field>

        <Field
          id="message"
          label="What do you have in mind?"
          error={errors.message}
          className="col-span-2 max-sm:col-span-1"
        >
          {(props) => (
            <textarea
              {...props}
              rows={4}
              maxLength={2000}
              required
              disabled={status === "submitting"}
              placeholder="How many people, which flavours, whether you'd like it wrapped…"
              className={`${props.className} resize-y`}
              value={form.message}
              onChange={(e) => update("message", e.target.value)}
            />
          )}
        </Field>
      </div>

      {/* Honeypot — off-screen, never focusable, never announced. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => update("website", e.target.value)}
        />
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-5 rounded-full bg-dark px-8 py-4 text-base font-medium text-page transition-colors hover:bg-dark-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-dark"
      >
        {status === "submitting" ? "Sending…" : "Send request"}
      </button>

      {generalError && (
        <p role="alert" className="mt-[14px] text-[15px] leading-[1.6] text-accent">
          {generalError}
        </p>
      )}
    </form>
  );
}
