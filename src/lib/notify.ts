import { orderReference } from "./format";
import { formatEgyptianMobile } from "./phone";
import { SLICING_ENABLED } from "./features";

/**
 * Baker notifications.
 *
 * v1 only needs "tell Shaymaa a request came in". The customer gets an on-page
 * confirmation and nothing else — no transactional email.
 *
 * Kept behind this interface so a WhatsApp Business / Twilio sender can be
 * dropped in without touching the routes. The console notifier is the default
 * so local development doesn't need credentials.
 */

export type Notification = {
  subject: string;
  body: string;
};

export interface Notifier {
  send(notification: Notification): Promise<void>;
}

class ConsoleNotifier implements Notifier {
  async send({ subject, body }: Notification) {
    console.log(`\n--- notification ---\n${subject}\n${body}\n--------------------\n`);
  }
}

/**
 * Sends via a WhatsApp Cloud API-style webhook. Left unwired on purpose: the
 * client hasn't supplied a WhatsApp Business number yet (one of the open
 * questions). Set NOTIFY_WEBHOOK_URL to switch it on.
 */
class WebhookNotifier implements Notifier {
  constructor(private readonly url: string) {}

  async send(notification: Notification) {
    try {
      const res = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(notification),
      });
      if (!res.ok) console.error(`Notifier: webhook returned ${res.status}`);
    } catch (error) {
      // A failed notification must never fail the customer's request — the
      // order is already committed by the time we get here.
      console.error("Notifier: webhook failed", error);
    }
  }
}

export function getNotifier(): Notifier {
  const url = process.env.NOTIFY_WEBHOOK_URL;
  return url ? new WebhookNotifier(url) : new ConsoleNotifier();
}

export function orderNotification(order: {
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  wantedDate: string;
  slicing: string;
  notes?: string | null;
  totalEgp: number;
  lines: string[];
}): Notification {
  return {
    subject: `New order request ${orderReference(order.orderNumber)} — ${order.customerName}`,
    body: [
      `Reference:  ${orderReference(order.orderNumber)}`,
      `Customer:   ${order.customerName}`,
      `WhatsApp:   ${formatEgyptianMobile(order.customerPhone)}`,
      `Wanted:     ${order.wantedDate}`,
      // Only worth a line when it's something other than the default.
      ...(SLICING_ENABLED || order.slicing === "sliced" ? [`Slicing:    ${order.slicing}`] : []),
      ``,
      ...order.lines.map((l) => `  ${l}`),
      ``,
      `Total:      ${order.totalEgp} EGP`,
      order.notes ? `\nNotes: ${order.notes}` : "",
    ].join("\n"),
  };
}
