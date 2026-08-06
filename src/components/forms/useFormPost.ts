"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Posting a public form to one of the API routes.
 *
 * The endpoints share a response contract — 201 on success, 422 with a
 * `fields` map for validation, 429 when rate-limited — so the handling is the
 * same for contact and custom requests. The checkout has its own copy because
 * it also owns basket clearing and an idempotency key.
 *
 * The in-flight guard is a ref, not state: two clicks in the same tick would
 * both read a stale `status` and both fire.
 */
export type FormPostState<TResult> = {
  status: "idle" | "submitting";
  errors: Record<string, string>;
  generalError: string | null;
  result: TResult | null;
};

export function useFormPost<TResult>(
  endpoint: string,
  /** Field names in display order, so focus lands on the first real problem. */
  fieldOrder: readonly string[],
) {
  const [state, setState] = useState<FormPostState<TResult>>({
    status: "idle",
    errors: {},
    generalError: null,
    result: null,
  });
  const inFlight = useRef(false);

  // Focus has to wait for the re-render. Calling focus() straight after
  // setState runs against the pre-render DOM and the flush discards it.
  useEffect(() => {
    const firstBad = fieldOrder.find((field) => state.errors[field]);
    if (firstBad) document.getElementById(firstBad)?.focus();
    // fieldOrder is a module-level constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.errors]);

  function clearFieldError(field: string) {
    setState((s) => (s.errors[field] ? { ...s, errors: { ...s.errors, [field]: "" } } : s));
  }

  async function submit(body: unknown) {
    if (inFlight.current) return;
    inFlight.current = true;
    setState((s) => ({ ...s, status: "submitting", errors: {}, generalError: null }));

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const errors: Record<string, string> = payload?.fields ?? {};
        const hasFieldErrors = fieldOrder.some((f) => errors[f]);
        setState({
          status: "idle",
          errors,
          // When a field already says what's wrong and takes focus, repeating
          // it by the button reads as a second, separate error.
          generalError: hasFieldErrors
            ? "Please check the highlighted fields above."
            : (payload?.error ??
              (response.status === 429
                ? "Too many messages just now. Please try again in a few minutes."
                : "Something went wrong. Please try again.")),
          result: null,
        });
        return;
      }

      setState({ status: "idle", errors: {}, generalError: null, result: payload as TResult });
    } catch {
      setState({
        status: "idle",
        errors: {},
        generalError:
          "We couldn't reach the bakery. Check your connection and try again — nothing has been sent.",
        result: null,
      });
    } finally {
      inFlight.current = false;
    }
  }

  return { ...state, submit, clearFieldError };
}
