"use client";

import { startTransition, useEffect, useRef } from "react";

type SaveState = { status: "idle" | "saved" | "error"; message?: string };

/**
 * After a save comes back with errors, moves focus to the first field marked
 * invalid, so keyboard and screen-reader users land on what needs fixing.
 * Returns the ref to put on the form.
 */
export function useFocusFirstInvalid(state: SaveState) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status !== "error") return;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return form;
}

/**
 * The form's submit handler. It hands the form to its Server Action by hand
 * rather than through <form action>: React resets a form once its action
 * finishes, which would wipe what was typed just as an error message asks for
 * it to be fixed.
 *
 * A second submit while one is saving is ignored, including one that comes
 * before the page has re-rendered (Enter pressed twice quickly), so the same
 * loaf can't be added twice.
 */
export function useGuardedSubmit(formAction: (data: FormData) => void, pending: boolean, state: SaveState) {
  const saving = useRef(false);
  // A finished save also changes `state`, in case one was too quick to show
  // as pending at all.
  useEffect(() => {
    if (!pending) saving.current = false;
  }, [pending, state]);

  return function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };
}

/**
 * The Save button and the message after a save, for the admin forms.
 *
 * The button is aria-disabled rather than disabled while saving, because a
 * disabled button loses keyboard focus; useGuardedSubmit ignores submits
 * meanwhile instead. The message area is always in the page, so screen readers announce
 * what appears in it, and it's emptied while saving so that the same message
 * twice in a row is still announced.
 */
export function SaveBar({ label, pending, state }: { label: string; pending: boolean; state: SaveState }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <button
        type="submit"
        aria-disabled={pending}
        className="rounded-full bg-cta px-8 py-4 text-base font-medium text-[#2a2015] transition-colors hover:bg-cta-hover aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
      >
        {pending ? "Saving…" : label}
      </button>

      <p
        role="status"
        className={`text-[15px] ${state.status === "saved" ? "text-status-confirmed-fg" : "text-accent"}`}
      >
        {pending ? "" : state.message}
      </p>
    </div>
  );
}
