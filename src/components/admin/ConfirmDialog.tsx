"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A yes-or-no question asked in the page itself, before the admin deletes
 * something.
 *
 * Not the browser's own confirm() box: some browsers never show it and
 * answer "Cancel" by themselves (in-app browsers on phones, or a site the
 * browser was told to stop prompting for), so the delete silently never
 * happened.
 *
 * A <dialog> opened with showModal(): the page behind can't be clicked or
 * tabbed to, Escape or a click outside the box backs out, and focus starts on
 * the button that changes nothing. While `busy` it stays open, so an error
 * can be shown in it.
 */

const BUTTON =
  "inline-flex min-h-11 items-center rounded-full px-5 text-[15px] transition-colors " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  /** What will happen, in a sentence or two. */
  children: ReactNode;
  /** The button that goes ahead, e.g. "Delete photo". */
  confirmLabel: string;
  /** That button's label while `busy`, e.g. "Deleting…". */
  busyLabel?: string;
  /** True while the change is being saved: the buttons wait, and it stays open. */
  busy?: boolean;
  /** Why the last attempt failed. */
  error?: string;
  onConfirm: () => void;
  /** Cancel, Escape, or a click outside the box. */
  onClose: () => void;
};

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, title, children, confirmLabel, busyLabel, busy = false, error = "", onConfirm, onClose } = props;
  const dialog = useShowModal(open);
  const id = useId();
  // Whether the last press began on the dimmed page rather than in the box.
  const pressedOutside = useRef(false);
  const backOut = () => {
    if (!busy) onClose();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      // Escape closes the dialog by itself; not while saving.
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      // However it closed, the page hears of it, so `open` matches the screen.
      onClose={() => {
        if (open) onClose();
      }}
      // The box has no padding of its own, so only the dimmed page around it
      // is the dialog itself. Both ends of the click have to be out there: a
      // text selection that starts in the box and ends outside isn't a "no".
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) backOut();
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-[460px] rounded-admin border border-line bg-card p-0 text-ink shadow-[0_24px_60px_rgba(51,41,31,0.25)] backdrop:bg-[rgba(51,41,31,0.45)]"
    >
      <div className="p-6">
        <h2 id={`${id}-title`} className="font-serif text-[25px] leading-[1.2] text-ink">
          {title}
        </h2>
        <div id={`${id}-text`} className="mt-3 text-base leading-[1.6] text-body">
          {children}
        </div>

        {/* Always in the dialog, so screen readers announce what appears in it. */}
        <p
          role="alert"
          className={
            error
              ? "mt-4 rounded-tile-sm bg-status-new-bg px-4 py-3 text-[15px] leading-[1.6] text-status-new-fg"
              : undefined
          }
        >
          {error}
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            data-dialog-cancel
            onClick={backOut}
            aria-disabled={busy}
            className={`${BUTTON} border border-line-strong text-body hover:border-accent hover:text-accent`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!busy) onConfirm();
            }}
            aria-disabled={busy}
            className={`${BUTTON} bg-accent-hover font-medium text-page hover:bg-dark`}
          >
            {busy && busyLabel ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Opens and closes the <dialog> as `open` changes. Opening puts focus on
 * Cancel; closing, however it happened, puts it back on whatever opened the
 * dialog, if that's still on the page.
 */
function useShowModal(open: boolean) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Before paint, so the box never shows with what comes after it closes.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open) {
      if (element.open) return;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      element.showModal();
      element.querySelector<HTMLElement>("[data-dialog-cancel]")?.focus();
      return;
    }
    if (element.open) element.close();
    if (opener.current?.isConnected) opener.current.focus();
    opener.current = null;
  }, [open]);

  return dialog;
}
