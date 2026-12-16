import { z } from "zod";
import type { LoafSize } from "@prisma/client";
import { SIZE_LABEL, formatEgp, formatWantedDate, orderReference } from "./format";

/**
 * Alerts on the baker's phone and computer when an order comes in (Web Push).
 * Plain functions: what an alert says, and checking the subscription a
 * browser hands over when alerts are turned on.
 */

/** What the service worker (public/admin-sw.js) shows. */
export type PushAlert = { title: string; body: string; url: string; tag: string };

/** A device getting alerts, as the dashboard lists it. `key` identifies it without its push address. */
export type AlertDevice = { id: string; key: string; label: string; addedOn: string };

export function orderAlert(order: {
  id: string;
  orderNumber: number;
  customerName: string;
  totalEgp: number;
  wantedDate: Date;
  items: { quantity: number; name: string; size: LoafSize }[];
}): PushAlert {
  const items = order.items
    .map((item) => `${item.quantity}× ${item.name} (${SIZE_LABEL[item.size].en.toLowerCase()})`)
    .join(", ");
  return {
    title: `New order ${orderReference(order.orderNumber)}`,
    body: `${order.customerName} · ${formatEgp(order.totalEgp)} EGP · for ${formatWantedDate(order.wantedDate)}\n${items}`,
    url: `/admin/orders/${order.id}`,
    tag: `order-${order.orderNumber}`,
  };
}

export function customRequestAlert(request: {
  id: string;
  requestNumber: number;
  name: string;
  occasion: string;
  dateNeeded: Date;
}): PushAlert {
  return {
    title: `New custom request #${request.requestNumber}`,
    body: `${request.name} · ${request.occasion} · for ${formatWantedDate(request.dateNeeded)}`,
    url: `/admin/custom/${request.id}`,
    tag: `custom-${request.requestNumber}`,
  };
}

/**
 * The push services browsers use: Google's (Chrome, Android, Samsung, Opera),
 * Mozilla's (Firefox), Apple's (Safari, iPhone) and Microsoft's (Edge on
 * Windows). A subscription pointing anywhere else is refused, since the
 * server sends a request to that address for every new order.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

export function isPushServiceUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password) return false;
  return PUSH_HOSTS.some((host) => host.test(url.hostname));
}

const base64url = (min: number, max: number) => new RegExp(`^[A-Za-z0-9_-]{${min},${max}}={0,2}$`);

/** The subscription as the browser's PushSubscription.toJSON() gives it. */
export const pushSubscriptionInput = z.object({
  endpoint: z.string().max(1000).refine(isPushServiceUrl, "That isn't a browser's push address"),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    // A P-256 public key (65 bytes) and a 16-byte secret, base64url-encoded.
    p256dh: z.string().regex(base64url(80, 100)),
    auth: z.string().regex(base64url(16, 32)),
  }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInput>;

const DEVICES: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Linux|CrOS/, "Linux"],
];

// Order matters: Edge and Opera also say "Chrome", and Chrome says "Safari".
const BROWSERS: [RegExp, string][] = [
  [/Edg\//, "Edge"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/OPR\//, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Version\/[\d.]+.*Safari\//, "Safari"],
];

/** "Windows · Chrome", "iPhone": how a device is listed on the dashboard. */
export function deviceLabel(userAgent: string): string {
  const pick = (names: [RegExp, string][]) => names.find(([pattern]) => pattern.test(userAgent))?.[1];
  return [pick(DEVICES), pick(BROWSERS)].filter(Boolean).join(" · ") || "A device";
}

/** The push service has forgotten this device (it was reset, or alerts were turned off in the browser). */
export function isSubscriptionGone(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("statusCode" in error)) return false;
  return error.statusCode === 404 || error.statusCode === 410;
}

/**
 * What came back from sending one alert to each device, in the same order:
 * how many got it, the devices their push service has forgotten (to remove),
 * and the other failures (worth logging; the device stays for next time).
 */
export function sortDeliveries<D extends { id: string }>(devices: readonly D[], results: readonly PromiseSettledResult<unknown>[]) {
  const rejected = devices.flatMap((device, i) => {
    const result = results[i];
    return result?.status === "rejected" ? [{ device, reason: result.reason as unknown }] : [];
  });
  return {
    sent: devices.length - rejected.length,
    gone: rejected.filter(({ reason }) => isSubscriptionGone(reason)).map(({ device }) => device.id),
    failed: rejected.filter(({ reason }) => !isSubscriptionGone(reason)),
  };
}

// --- a burst of orders --------------------------------------------------------

export type GateDecision = "send" | "summarize" | "skip";

/**
 * Keeps a burst of orders (a busy evening, or someone sending junk orders)
 * from buzzing the phone without end: up to `limit` alerts in any `windowMs`,
 * then one summary alert, then nothing until the window has room again. The
 * dashboard still lists every order.
 */
export function createAlertGate({ limit, windowMs }: { limit: number; windowMs: number }, now: () => number = Date.now) {
  let sent: readonly number[] = [];
  let summarizedAt: number | null = null;

  return {
    admit(): GateDecision {
      const at = now();
      sent = sent.filter((time) => at - time < windowMs);
      if (sent.length < limit) {
        sent = [...sent, at];
        return "send";
      }
      if (summarizedAt === null || at - summarizedAt >= windowMs) {
        summarizedAt = at;
        return "summarize";
      }
      return "skip";
    },
  };
}

/** Sent instead of more alerts during a burst. The tag makes a later one replace it quietly. */
export function busyAlert(): PushAlert {
  return {
    title: "Lots of new orders",
    body: "Orders are coming in fast, so alerts are paused for a few minutes. Open the dashboard to see them all.",
    url: "/admin",
    tag: "many-orders",
  };
}
