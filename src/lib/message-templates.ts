import type { Locale, OrderStatus } from "@prisma/client";

/**
 * The wording of the WhatsApp messages, editable at /admin/settings/messages.
 *
 * Each order status has a message in each language, with blanks such as
 * {name} that are filled in from the order. The baker's wording is stored as
 * overrides of the defaults below (SiteSettings.messageTemplates), so a
 * message nobody has edited keeps following the defaults.
 *
 * Plain functions with no server imports: the messages page previews the
 * wording in the browser with the same code that writes the real message.
 */

export type OrderMessageKey = `${OrderStatus}.${Locale}`;
/** "greeting" is the first line of a chat a customer starts from the site. */
export type MessageKey = OrderMessageKey | "greeting";
export type MessageTemplates = Record<MessageKey, string>;

export const ORDER_STATUSES: readonly OrderStatus[] = ["new", "confirmed", "baked", "collected", "cancelled"];

/** The blanks an order message can use, and what each becomes. */
export const ORDER_BLANKS = [
  "name",
  "order_number",
  "items",
  "date",
  "total",
  "payment",
  "wallet",
  "instapay",
  "instapay_link",
] as const;
export type OrderBlank = (typeof ORDER_BLANKS)[number];

export const BLANK_HELP: Record<OrderBlank, string> = {
  name: "The customer's first name",
  order_number: "The order number, like #1225",
  items: "What they ordered, like 2× Classic Sourdough (large)",
  date: "The bake date, like Sun 13 Dec",
  total: "The total in EGP, like 480",
  payment: "Your payment details, one per line",
  wallet: "Your wallet number",
  instapay: "Your InstaPay address",
  instapay_link: "Your InstaPay link",
};

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_GREETING_LENGTH = 300;

export const DEFAULT_TEMPLATES: MessageTemplates = {
  "new.en":
    "Hi {name}, this is Shaymaa's Sourdough 🌾\n" +
    "Thank you for your order {order_number} — {items} for {date}, {total} EGP in total.\n\n" +
    "To confirm it, please send {total} EGP to:\n{payment}\n\n" +
    "Send me a screenshot once it's done and I'll confirm your bake 🍞",
  "confirmed.en":
    "Hi {name}, your transfer came through and your order {order_number} is confirmed for {date} — {items}, {total} EGP. Thank you 🌾",
  "baked.en": "Hi {name}, your order {order_number} is ready — {items}, {total} EGP.",
  "collected.en": "Hi {name}, about your order {order_number}.",
  "cancelled.en": "Hi {name}, about your order {order_number}.",

  // Payment now comes before confirmation, so the first message asks for it.
  "new.ar":
    "مرحباً {name}، معك شيماء ساوردو 🌾\n" +
    "شكراً لطلبك {order_number} — {items} ليوم {date}، بإجمالي {total} جنيه.\n\n" +
    "لتأكيد الطلب، من فضلك حوّل {total} جنيه على:\n{payment}\n\n" +
    "وابعتلي صورة التحويل وأأكد لك الطلب 🍞",
  "confirmed.ar": "مرحباً {name}، وصلني التحويل وتم تأكيد طلبك {order_number} ليوم {date} — {items}، {total} جنيه. شكراً لك 🌾",
  "baked.ar": "مرحباً {name}، طلبك {order_number} جاهز — {items}، {total} جنيه.",
  "collected.ar": "مرحباً {name}، بخصوص طلبك {order_number}.",
  "cancelled.ar": "مرحباً {name}، بخصوص طلبك {order_number}.",

  greeting: "Hi Shaymaa! I'd like to ask about your sourdough.",
};

export const MESSAGE_KEYS = Object.keys(DEFAULT_TEMPLATES) as MessageKey[];

const BLANK = /\{([A-Za-z_]+)\}/g;

/**
 * Fills in the blanks. A line whose blanks all come out empty is left out
 * entirely, so "InstaPay link: {instapay_link}" disappears while no link is
 * set rather than leaving a label with nothing after it. Anything in braces
 * that isn't a known blank stays exactly as written.
 */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  const known = (name: string) => Object.hasOwn(values, name);
  const lines = template.replace(/\r\n?/g, "\n").split("\n");
  const kept = lines.flatMap((line) => {
    const blanks = [...line.matchAll(BLANK)].map((match) => match[1]).filter(known);
    if (blanks.length > 0 && blanks.every((name) => values[name].trim() === "")) return [];
    return [line.replace(BLANK, (whole, name: string) => (known(name) ? values[name] : whole))];
  });
  return kept.join("\n").trim();
}

/** Blanks in the wording that don't exist (usually a typo), each once. */
export function unknownBlanks(template: string, allowed: readonly string[]): string[] {
  const names = [...template.matchAll(BLANK)].map((match) => match[1]);
  return [...new Set(names.filter((name) => !allowed.includes(name)))];
}

/** Why this wording can't be saved, or null when it's fine. */
export function templateProblem(key: MessageKey, template: string): string | null {
  const isGreeting = key === "greeting";
  const max = isGreeting ? MAX_GREETING_LENGTH : MAX_MESSAGE_LENGTH;
  if (template.length > max) return `That's too long: keep it under ${max} characters.`;

  const unknown = unknownBlanks(template, isGreeting ? [] : ORDER_BLANKS);
  if (unknown.length === 0) return null;
  const list = unknown.map((name) => `{${name}}`).join(", ");
  return isGreeting
    ? `This message goes out before there's an order, so it can't fill in ${list}.`
    : `${list} isn't one of the blanks listed at the top of the page. Check the spelling.`;
}

/**
 * The wording to use: the baker's saved wording where there is some, the
 * default everywhere else. Accepts whatever the database column holds and
 * ignores anything that isn't a known message's text.
 */
export function withDefaults(stored: unknown): MessageTemplates {
  const saved = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  return Object.fromEntries(
    MESSAGE_KEYS.map((key) => {
      const value = saved[key];
      return [key, typeof value === "string" && value.trim() ? value : DEFAULT_TEMPLATES[key]];
    }),
  ) as MessageTemplates;
}

/**
 * What to store: only wording that differs from the default, so a later
 * improvement to a default still reaches every message nobody has edited.
 * An emptied message goes back to its default.
 */
export function overridesOf(templates: Partial<MessageTemplates>): Partial<MessageTemplates> {
  return Object.fromEntries(
    MESSAGE_KEYS.flatMap((key) => {
      const value = templates[key]?.replace(/\r\n?/g, "\n").trim();
      return value && value !== DEFAULT_TEMPLATES[key] ? [[key, value]] : [];
    }),
  );
}
