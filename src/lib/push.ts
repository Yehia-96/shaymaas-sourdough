import "server-only";

import { createHash } from "node:crypto";
import webpush from "web-push";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { SITE_URL } from "./site-url";
import { describeError } from "./errors";
import { sortDeliveries, type AlertDevice, type PushAlert } from "./alerts";
import { formatWantedDate } from "./format";

/**
 * Sending alerts to the devices that have turned them on (Web Push).
 *
 * Each alert is encrypted for its device and handed to that browser's push
 * service, which delivers it even when the dashboard isn't open. Free, and
 * nothing to sign up for: the site signs its alerts with its own key pair,
 * made the first time anyone turns alerts on.
 */

type Keys = { publicKey: string; privateKey: string };

const holder = globalThis as unknown as { shaymaasPushKeys?: Keys };

/** The site's key pair for signing alerts. It never changes once made. */
export async function pushKeys(): Promise<Keys> {
  if (holder.shaymaasPushKeys) return holder.shaymaasPushKeys;
  const saved = (await db.pushKeys.findUnique({ where: { id: "singleton" } })) ?? (await createKeys());
  holder.shaymaasPushKeys = { publicKey: saved.publicKey, privateKey: saved.privateKey };
  return holder.shaymaasPushKeys;
}

async function createKeys(): Promise<Keys> {
  try {
    return await db.pushKeys.create({ data: { id: "singleton", ...webpush.generateVAPIDKeys() } });
  } catch (error) {
    // Two requests made keys at the same moment: keep the pair saved first.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return db.pushKeys.findUniqueOrThrow({ where: { id: "singleton" } });
    }
    throw error;
  }
}

/**
 * A short name for a device's subscription, so the dashboard can mark "this
 * device" without the page being handed the subscription itself. The
 * dashboard works out the same from the browser (deviceKey in
 * src/components/admin/useAlerts.ts).
 */
export function subscriptionKey(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 16);
}

/** The devices getting alerts, oldest first, for the dashboard. */
export async function alertDevices(): Promise<AlertDevice[]> {
  const devices = await db.pushSubscription.findMany({
    select: { id: true, endpoint: true, label: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return devices.map((device) => ({
    id: device.id,
    key: subscriptionKey(device.endpoint),
    label: device.label || "A device",
    addedOn: formatWantedDate(device.createdAt),
  }));
}

/**
 * What the dashboard's alerts panel needs. Alerts are an extra: if they can't
 * be read just now, the panel says so and the rest of the dashboard opens as
 * usual. (The key pair is made here the first time, so this can write.)
 */
export async function alertsSetup(): Promise<{ publicKey: string | null; devices: AlertDevice[] }> {
  try {
    const [keys, devices] = await Promise.all([pushKeys(), alertDevices()]);
    return { publicKey: keys.publicKey, devices };
  } catch (error) {
    console.error("Alerts: couldn't load the devices or keys for the dashboard,", describeError(error));
    return { publicKey: null, devices: [] };
  }
}

/**
 * Who sends these alerts, which push services ask for. Apple refuses one on
 * localhost, so a local test server names a placeholder.
 */
function sender(): string {
  return SITE_URL.startsWith("https://") ? SITE_URL : "mailto:alerts@example.com";
}

/** A phone that's switched off gets an alert when it's back on, up to a day later. */
const KEEP_FOR_SECONDS = 24 * 60 * 60;

const DEVICE = { id: true, endpoint: true, p256dh: true, auth: true } as const;
type Device = { id: string; endpoint: string; p256dh: string; auth: string };

export type Delivery = { sent: number; failed: number };

async function sendToDevices(devices: Device[], alert: PushAlert): Promise<Delivery> {
  if (devices.length === 0) return { sent: 0, failed: 0 };
  const keys = await pushKeys();
  const options = {
    vapidDetails: { subject: sender(), ...keys },
    TTL: KEEP_FOR_SECONDS,
    urgency: "high" as const,
    timeout: 10_000,
  };
  const payload = JSON.stringify(alert);

  const results = await Promise.allSettled(
    devices.map((device) =>
      webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, options),
    ),
  );

  const { sent, gone, failed } = sortDeliveries(devices, results);
  for (const { device, reason } of failed) {
    console.error(`Alerts: couldn't reach device ${device.id},`, describePushFailure(reason));
  }
  // The browser was reset or alerts were turned off in its settings.
  if (gone.length > 0) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });

  return { sent, failed: devices.length - sent };
}

function describePushFailure(reason: unknown): string {
  const status = reason && typeof reason === "object" && "statusCode" in reason ? ` (status ${String(reason.statusCode)})` : "";
  return `${describeError(reason)}${status}`;
}

export async function alertEveryDevice(alert: PushAlert): Promise<Delivery> {
  return sendToDevices(await db.pushSubscription.findMany({ select: DEVICE }), alert);
}

/** For the "send a test alert" button: just the device that asked. null if it isn't signed up. */
export async function alertOneDevice(endpoint: string, alert: PushAlert): Promise<Delivery | null> {
  const device = await db.pushSubscription.findUnique({ where: { endpoint }, select: DEVICE });
  return device ? sendToDevices([device], alert) : null;
}
