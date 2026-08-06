"use client";

import { useState } from "react";
import { Field } from "@/components/order/Field";
import { useFormPost } from "./useFormPost";

const FIELDS = ["name", "contact", "message"] as const;

export function ContactForm() {
  const [form, setForm] = useState({ name: "", contact: "", message: "", website: "" });
  const { status, errors, generalError, result, submit, clearFieldError } =
    useFormPost<{ ok: true }>("/api/contact", FIELDS);

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    clearFieldError(key);
  }

  if (result) {
    return (
      <div
        role="status"
        className="rounded-card border border-line bg-card p-[26px] max-md:p-5"
      >
        <h2 className="font-serif text-[26px] text-ink">Message sent</h2>
        <p className="mt-3 text-base leading-[1.7] text-body">
          Thanks — Shaymaa will get back to you herself. If it&rsquo;s urgent, WhatsApp is usually
          the fastest way to reach her.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(form);
      }}
      className="rounded-card border border-line bg-card p-[26px] max-md:p-5"
    >
      <h2 className="mb-[18px] font-serif text-[26px] text-ink">Send a message</h2>

      <div className="grid gap-4">
        <Field id="name" label="Name" error={errors.name}>
          {(props) => (
            <input
              {...props}
              type="text"
              autoComplete="name"
              placeholder="Your name"
              required
              disabled={status === "submitting"}
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
            />
          )}
        </Field>

        <Field id="contact" label="Phone or email" error={errors.contact}>
          {(props) => (
            <input
              {...props}
              type="text"
              placeholder="However you'd like us to reply"
              required
              disabled={status === "submitting"}
              value={form.contact}
              onChange={(e) => update("contact", e.target.value)}
            />
          )}
        </Field>

        <Field id="message" label="Message" error={errors.message}>
          {(props) => (
            <textarea
              {...props}
              rows={5}
              maxLength={2000}
              required
              disabled={status === "submitting"}
              placeholder="What would you like to know?"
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
        {status === "submitting" ? "Sending…" : "Send message"}
      </button>

      {generalError && (
        <p role="alert" className="mt-[14px] text-[15px] leading-[1.6] text-accent">
          {generalError}
        </p>
      )}
    </form>
  );
}
