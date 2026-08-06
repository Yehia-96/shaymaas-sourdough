import type { Locale, LoafSize, OrderStatus, Slicing } from "@prisma/client";
import { SIZE_LABEL, formatEgp, formatWantedDate, orderReference } from "./format";

/**
 * Builds the message Shaymaa sends to confirm an order.
 *
 * Confirmation happens on WhatsApp — the site never messages a customer — so
 * the dashboard's job is to get her into the right conversation with the
 * details already typed. She can edit before sending; nothing is automatic.
 *
 * Written in the language the customer ordered in (`Order.locale`), because
 * replying in English to someone who ordered in Arabic is a poor greeting.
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

function describeItems(order: OrderForMessage, locale: Locale): string {
  const parts = order.items.map((item) => {
    const product = item.variant.product;
    if (locale === "ar") {
      const size = item.variant.size === "mini" ? "ميني " : "";
      return `${item.quantity}× ${size}${product.nameAr}`;
    }
    const size = SIZE_LABEL[item.variant.size].en.toLowerCase();
    return `${item.quantity}× ${product.nameEn} (${size})`;
  });
  // Arabic has its own comma (U+060C); a Latin one reads as a typo.
  return parts.join(locale === "ar" ? "، " : ", ");
}

export type PaymentDetails = {
  walletNumber: string;
  instapayHandle: string;
};

/**
 * The "how to pay" block. Only lists methods that are actually configured; if
 * neither is, it names them without details and the dashboard warns Shaymaa to
 * fill them in — better a vague message she can edit than a made-up number.
 *
 * Wallet numbers and InstaPay handles stay in Western digits in both languages
 * so they can be copied and used.
 */
function paymentBlock(payment: PaymentDetails, total: string, ar: boolean): string {
  const methods: string[] = [];
  if (payment.walletNumber.trim()) {
    methods.push(ar ? `• محفظة: ${payment.walletNumber}` : `• Wallet: ${payment.walletNumber}`);
  }
  if (payment.instapayHandle.trim()) {
    methods.push(
      ar ? `• إنستاباي: ${payment.instapayHandle}` : `• InstaPay: ${payment.instapayHandle}`,
    );
  }

  if (ar) {
    const head = `لتأكيد الطلب، من فضلك حوّل ${total} جنيه`;
    const body = methods.length ? `${head} على:\n${methods.join("\n")}` : `${head} على المحفظة أو إنستاباي`;
    return `${body}\n\nوابعتلي صورة التحويل وأأكد لك الطلب 🍞`;
  }

  const head = `To confirm it, please send ${total} EGP`;
  const body = methods.length ? `${head} to:\n${methods.join("\n")}` : `${head} by wallet or InstaPay`;
  return `${body}\n\nSend me a screenshot once it's done and I'll confirm your bake 🍞`;
}

export function orderWhatsappMessage(order: OrderForMessage, payment: PaymentDetails): string {
  const ar = order.locale === "ar";
  const name = firstName(order.customerName);
  const ref = orderReference(order.orderNumber);
  const items = describeItems(order, order.locale);
  const date = formatWantedDate(order.wantedDate, order.locale);
  const total = formatEgp(order.totalEgp);
  const sliced = order.slicing === "sliced";

  if (ar) {
    const slicingNote = sliced ? " (مقطّع)" : "";
    switch (order.status) {
      case "new":
        // Payment now comes *before* confirmation, so this message asks for it
        // rather than only asking whether to go ahead.
        return `مرحباً ${name}، معك شيماء ساوردو 🌾\nشكراً لطلبك ${ref} — ${items}${slicingNote} ليوم ${date}، بإجمالي ${total} جنيه.\n\n${paymentBlock(payment, total, true)}`;
      case "confirmed":
        // By now the transfer has arrived, so this acknowledges it.
        return `مرحباً ${name}، وصلني التحويل وتم تأكيد طلبك ${ref} ليوم ${date} — ${items}${slicingNote}، ${total} جنيه. شكراً لك 🌾`;
      case "baked":
        return `مرحباً ${name}، طلبك ${ref} جاهز — ${items}${slicingNote}، ${total} جنيه.`;
      default:
        return `مرحباً ${name}، بخصوص طلبك ${ref}.`;
    }
  }

  const slicingNote = sliced ? ", sliced" : "";
  switch (order.status) {
    case "new":
      return `Hi ${name}, this is Shaymaa's Sourdough 🌾\nThank you for your order ${ref} — ${items}${slicingNote} for ${date}, ${total} EGP in total.\n\n${paymentBlock(payment, total, false)}`;
    case "confirmed":
      return `Hi ${name}, your transfer came through and your order ${ref} is confirmed for ${date} — ${items}${slicingNote}, ${total} EGP. Thank you 🌾`;
    case "baked":
      return `Hi ${name}, your order ${ref} is ready — ${items}${slicingNote}, ${total} EGP.`;
    default:
      return `Hi ${name}, about your order ${ref}.`;
  }
}

/** wa.me link with the message prefilled. */
export function whatsappLink(e164Phone: string, message: string): string {
  // wa.me wants digits only, no leading plus.
  const digits = e164Phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
