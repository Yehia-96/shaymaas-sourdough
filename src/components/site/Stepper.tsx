"use client";

/**
 * The −/count/+ pill, presentational and controlled.
 *
 * Two callers want different behaviour: the product cards and order lines
 * write straight through to the basket, while the product page picks a
 * quantity locally and only commits it when "Add to order" is pressed. So the
 * control itself owns no state.
 *
 * Real <button>s rather than the prototype's clickable <span>s, so it works
 * from the keyboard and is announced. Tap targets grow to 44px on small
 * screens, per the handoff's mobile note.
 */
export function Stepper({
  value,
  onChange,
  label,
  size = "md",
  min = 0,
  max = 20,
  disabled = false,
}: {
  value: number;
  onChange: (next: number) => void;
  /** Accessible name, e.g. "Classic Sourdough, large". */
  label: string;
  size?: "md" | "lg";
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const gap = size === "lg" ? "gap-[18px]" : "gap-[14px]";
  const pad = size === "lg" ? "px-5 py-[13px] text-lg" : "px-[14px] py-[7px] text-base";
  const hit = "grid size-6 place-items-center leading-none max-md:size-11";
  const width = size === "lg" ? "min-w-[14px]" : "min-w-3";

  return (
    <span
      className={`inline-flex items-center ${gap} ${pad} rounded-full border border-line-strong text-body`}
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label={`Remove one ${label}`}
        className={`${hit} transition-colors hover:text-accent disabled:opacity-35 disabled:hover:text-body`}
      >
        −
      </button>
      <b
        className={`${width} text-center font-medium tabular-nums text-ink`}
        aria-live="polite"
        aria-label={`${value} ${label}`}
      >
        {value}
      </b>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label={`Add one ${label}`}
        className={`${hit} transition-colors hover:text-accent disabled:opacity-35 disabled:hover:text-body`}
      >
        +
      </button>
    </span>
  );
}
