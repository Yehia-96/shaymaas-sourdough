"use client";

import { useActionState, useState } from "react";
import { updateMessages, type MessagesFormState } from "@/app/admin/settings/messages/actions";
import {
  DEFAULT_TEMPLATES,
  ORDER_STATUSES,
  fillTemplate,
  type MessageKey,
  type MessageTemplates,
} from "@/lib/message-templates";
import { Field } from "@/components/order/Field";
import { AdminSection as Section } from "./AdminSection";
import { SaveBar, useFocusFirstInvalid, useGuardedSubmit } from "./SaveBar";

/**
 * The wording of each WhatsApp message, in English and Arabic, with a preview
 * that fills the blanks from a sample order as you type.
 */

const ABOUT: Record<(typeof ORDER_STATUSES)[number], { title: string; description: string; rows: number }> = {
  new: { title: "New order", description: "Thanks the customer and asks them to pay. It's the message on every new order.", rows: 9 },
  confirmed: { title: "Payment received", description: "On an order you've confirmed.", rows: 4 },
  baked: { title: "Ready", description: "On an order you've marked baked.", rows: 3 },
  collected: { title: "Collected", description: "On an order that's been picked up.", rows: 2 },
  cancelled: { title: "Cancelled", description: "On a cancelled order.", rows: 2 },
};

/** What each blank becomes in the previews, per language. */
export type SampleValues = Record<"en" | "ar", Readonly<Record<string, string>>>;

type Change = (key: MessageKey, value: string) => void;

const INITIAL: MessagesFormState = { status: "idle", errors: {} };

export function MessagesForm({ templates, sample }: { templates: MessageTemplates; sample: SampleValues }) {
  const [state, formAction, pending] = useActionState(updateMessages, INITIAL);
  const form = useFocusFirstInvalid(state);
  const handleSubmit = useGuardedSubmit(formAction, pending, state);
  const [text, setText] = useState(templates);
  const change: Change = (key, value) => setText((current) => ({ ...current, [key]: value }));

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="grid gap-[22px]">
      {ORDER_STATUSES.map((status) => (
        <Section key={status} title={ABOUT[status].title} description={ABOUT[status].description}>
          {(["en", "ar"] as const).map((locale) => {
            const key: MessageKey = `${status}.${locale}`;
            return (
              <MessageBox
                key={key}
                name={key}
                label={locale === "ar" ? "Arabic" : "English"}
                arabic={locale === "ar"}
                rows={ABOUT[status].rows}
                value={text[key]}
                error={state.errors[key]}
                preview={fillTemplate(text[key], sample[locale])}
                onChange={change}
              />
            );
          })}
        </Section>
      ))}

      <Section
        title="Website greeting"
        description="When a customer taps WhatsApp on the website, the chat opens with this already typed. It goes out before there's an order, so it can't use blanks."
      >
        <MessageBox
          name="greeting"
          label="Greeting"
          rows={2}
          value={text.greeting}
          error={state.errors.greeting}
          onChange={change}
          wide
        />
      </Section>

      <SaveBar label="Save messages" pending={pending} state={state} />
    </form>
  );
}

function MessageBox({
  name,
  label,
  arabic = false,
  rows,
  value,
  error,
  preview,
  onChange,
  wide = false,
}: {
  name: MessageKey;
  label: string;
  arabic?: boolean;
  rows: number;
  value: string;
  error?: string;
  preview?: string;
  onChange: Change;
  wide?: boolean;
}) {
  const isOriginal = value.trim() === DEFAULT_TEMPLATES[name];
  const language = arabic ? { lang: "ar", dir: "rtl" as const } : {};

  return (
    <div className={wide ? "col-span-2 max-sm:col-span-1" : undefined}>
      <Field id={`message-${name.replace(".", "-")}`} label={label} error={error}>
        {(p) => (
          <textarea {...p} {...language} name={name} rows={rows} value={value} onChange={(e) => onChange(name, e.target.value)} />
        )}
      </Field>

      {/* aria-disabled rather than disabled, so the button keeps keyboard
          focus after it's used. */}
      <button
        type="button"
        aria-disabled={isOriginal}
        onClick={() => !isOriginal && onChange(name, DEFAULT_TEMPLATES[name])}
        className="mt-2 text-[13px] text-accent underline aria-disabled:cursor-default aria-disabled:text-faint aria-disabled:no-underline max-md:min-h-11"
      >
        {isOriginal ? "This is the original wording" : "Go back to the original wording"}
      </button>

      {preview !== undefined && (
        <>
          <p className="mt-3 text-xs uppercase tracking-[0.2em] text-sand">Preview</p>
          <pre
            {...language}
            className="mt-2 rounded-tile bg-panel p-4 font-sans text-[15px] leading-[1.7] whitespace-pre-wrap text-body"
          >
            {preview}
          </pre>
        </>
      )}
    </div>
  );
}
