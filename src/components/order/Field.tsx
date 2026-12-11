/**
 * Labelled form control, styled to the design's inputs (12px radius, cream
 * fill, 1px #e3d5c2 border).
 *
 * The prototype's fields were bare <input>s with placeholder-only labelling.
 * These wire up real <label>/id association plus aria-invalid and
 * aria-describedby, so an error is announced rather than just coloured.
 */
export function Field({
  id,
  label,
  error,
  hint,
  className = "",
  children,
}: {
  id: string;
  label: string;
  error?: string;
  /** Short guidance under the control, announced with it. */
  hint?: string;
  className?: string;
  children: (props: {
    id: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
    className: string;
  }) => React.ReactNode;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ");

  const control =
    "mt-[7px] block w-full rounded-input border bg-page px-[15px] py-[13px] font-sans text-base text-ink " +
    "placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 " +
    (error ? "border-accent" : "border-line-strong focus-visible:border-accent");

  return (
    <label htmlFor={id} className={`block text-sm text-body ${className}`}>
      {label}
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
        className: control,
      })}
      {hint && (
        <span id={hintId} className="mt-[6px] block text-[13px] leading-[1.5] text-faint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className="mt-[6px] block text-[13px] text-accent">
          {error}
        </span>
      )}
    </label>
  );
}
