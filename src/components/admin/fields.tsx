import { Field } from "@/components/order/Field";

/**
 * The admin forms' text boxes: a labelled Field holding its saved value.
 *
 * Uncontrolled (defaultValue), so whatever was typed stays in the box when a
 * save comes back with errors.
 */

/** Spans both columns of an AdminSection. */
const WIDE = "col-span-2 max-sm:col-span-1";

type CommonProps = {
  name: string;
  label: string;
  error?: string;
  /** Takes the full width of the section. */
  wide?: boolean;
  /** Arabic text, so it's read out and spellchecked as Arabic. */
  arabic?: boolean;
};

type TextInputProps = CommonProps & {
  value: string | number | null;
  hint?: string;
  /** More attributes for the <input>: its type, placeholder, limits. */
  input?: React.InputHTMLAttributes<HTMLInputElement>;
};

export function TextInput({ name, label, value, error, hint, wide, arabic, input }: TextInputProps) {
  return (
    <Field id={name} label={label} error={error} hint={hint} className={wide ? WIDE : undefined}>
      {(p) => (
        <input
          type="text"
          {...input}
          {...p}
          name={name}
          lang={arabic ? "ar" : undefined}
          defaultValue={value ?? ""}
        />
      )}
    </Field>
  );
}

export function TextArea({ name, label, value, error, wide, arabic, rows }: CommonProps & { value: string; rows: number }) {
  return (
    <Field id={name} label={label} error={error} className={wide ? WIDE : undefined}>
      {(p) => <textarea {...p} name={name} rows={rows} lang={arabic ? "ar" : undefined} defaultValue={value} />}
    </Field>
  );
}
