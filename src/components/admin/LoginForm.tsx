"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Field } from "@/components/order/Field";

/** `next` is already validated server-side in the login page. */
export function LoginForm({ next }: { next: Route }) {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "submitting">("idle");
  const inFlight = useRef(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setStatus("submitting");
    setErrors({});
    setGeneralError(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        setErrors(body?.fields ?? {});
        setGeneralError(body?.error ?? "Could not sign in. Please try again.");
        return;
      }

      // refresh() so the server components re-run and pick up the new session.
      router.replace(next);
      router.refresh();
    } catch {
      setGeneralError("Could not reach the server. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      setStatus("idle");
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="rounded-card border border-line bg-card p-[26px] max-md:p-5"
    >
      <div className="grid gap-4">
        <Field id="email" label="Email" error={errors.email}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="username"
              autoFocus
              required
              disabled={status === "submitting"}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          )}
        </Field>

        <Field id="password" label="Password" error={errors.password}>
          {(props) => (
            <input
              {...props}
              type="password"
              autoComplete="current-password"
              required
              disabled={status === "submitting"}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          )}
        </Field>
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-5 w-full rounded-full bg-dark px-8 py-4 text-base font-medium text-page transition-colors hover:bg-dark-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-dark"
      >
        {status === "submitting" ? "Signing in…" : "Sign in"}
      </button>

      {generalError && (
        <p role="alert" className="mt-[14px] text-[15px] leading-[1.6] text-accent">
          {generalError}
        </p>
      )}
    </form>
  );
}
