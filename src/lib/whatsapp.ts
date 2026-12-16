import type { Locale, LoafSize, OrderStatus, Slicing } from "@prisma/client";
import { SIZE_LABEL, formatEgp, formatWantedDate, orderReference } from "./format";
import {
  DEFAULT_TEMPLATES,
  fillTemplate,
  type MessageTemplates,
  type OrderBlank,
  type OrderMessageKey,
} from "./message-templates";

/**
 * Builds the message Shaymaa sends about an order.
 *
 * Confirmation happens on WhatsApp — the site never messages a customer — so
 * the dashboard's job is to get her into the right conversation with the
 * details already typed. She can edit before sending; nothing is automatic.
 *
 * The wording comes from the templates editable at /admin/settings/messages,
 * in the language the customer ordered in (`Order.locale`), because replying
 * in English to someone who ordered in Arabic is a poor greeting.
 */

type OrderForMessage = {
  orderNumber: number;
  customerName: string;
  wantedDate: Date;
  slicing: Slicing;
  status: OrderStatus;
  totalEgp: number;
  locale: Locale;
  items: {
    quantity: number;
    variant: { size: LoafSize; product: { nameEn: string; nameAr: string } };
  }[];
};

/** First name only — "Nour Abdelrahman" opens a message better as "Nour". */
function firstName(full: string): string {
  return full.trim().split(/\s+/)[0] ?? full;
}

function describeItems(order: OrderForMessage): string {
  const ar = order.locale === "ar";
  const parts = order.items.map((item) => {
    const product = item.variant.product;
    if (ar) {
      const size = item.variant.size === "mini" ? "ميني " : "";
      return `${item.quantity}× ${size}${product.nameAr}`;
    }
    const size = SIZE_LABEL[item.variant.size].en.toLowerCase();
    return `${item.quantity}× ${product.nameEn} (${size})`;
  });
  // Arabic has its own comma (U+060C); a Latin one reads as a typo.
  const items = parts.join(ar ? "، " : ", ");
  if (order.slicing !== "sliced") return items;
  return `${items}${ar ? " (مقطّع)" : ", sliced"}`;
}

export type PaymentDetails = {
  walletNumber: string;
  instapayHandle: string;
  instapayLink: string;
};

/**
 * The {payment} blank: one line per method that's actually set. If none is,
 * it names the methods without details and the dashboard warns Shaymaa to
 * fill them in — better a vague line that can be edited than a made-up number.
 *
 * Wallet numbers and InstaPay details stay in Western digits in both
 * languages so they can be copied and used.
 */
function paymentLines(payment: PaymentDetails, ar: boolean): string {
  const wallet = payment.walletNumber.trim();
  const handle = payment.instapayHandle.trim();
  const link = payment.instapayLink.trim();
  const lines = [
    wallet && (ar ? `• محفظة: ${wallet}` : `• Wallet: ${wallet}`),
    handle && (ar ? `• إنستاباي: ${handle}` : `• InstaPay: ${handle}`),
    link && (ar ? `• رابط إنستاباي: ${link}` : `• InstaPay link: ${link}`),
  ].filter(Boolean);
  if (lines.length > 0) return lines.join("\n");
  return ar ? "• المحفظة أو إنستاباي" : "• Wallet or InstaPay";
}

/** What each blank in a message becomes for this order. */
export function orderMessageValues(order: OrderForMessage, payment: PaymentDetails): Record<OrderBlank, string> {
  return {
    name: firstName(order.customerName),
    order_number: orderReference(order.orderNumber),
    items: describeItems(order),
    date: formatWantedDate(order.wantedDate, order.locale),
    total: formatEgp(order.totalEgp),
    payment: paymentLines(payment, order.locale === "ar"),
    wallet: payment.walletNumber.trim(),
    instapay: payment.instapayHandle.trim(),
    instapay_link: payment.instapayLink.trim(),
  };
}

export function orderWhatsappMessage(
  order: OrderForMessage,
  payment: PaymentDetails,
  templates: MessageTemplates = DEFAULT_TEMPLATES,
): string {
  const key: OrderMessageKey = `${order.status}.${order.locale}`;
  return fillTemplate(templates[key], orderMessageValues(order, payment));
}

/** wa.me link with the message prefilled. */
export function whatsappLink(e164Phone: string, message: string): string {
  // wa.me wants digits only, no leading plus.
  const digits = e164Phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
