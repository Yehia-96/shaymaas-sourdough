"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import { deviceLabel, pushSubscriptionInput } from "@/lib/alerts";
import { alertOneDevice } from "@/lib/push";

/**
 * Turning new-order alerts on and off for a device. Like every admin action,
 * each starts with requireAdmin(): an action is a public POST endpoint.
 */

export type AlertsResult = { ok: true } | { ok: false; message: string };

const TRY_AGAIN = "Couldn't save just now. Please try again in a moment.";

const isEndpoint = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 1000;

/** The host of a subscription's push address, for the log. Never the whole address: that works like a key. */
function pushServiceOf(subscription: unknown): string {
  const endpoint = subscription && typeof subscription === "object" && "endpoint" in subscription ? subscription.endpoint : null;
  if (typeof endpoint !== "string") return "missing";
  try {
    return new URL(endpoint).host.slice(0, 100) || "missing";
  } catch {
    return "not a link";
  }
}

/** Saves this device's subscription (from PushSubscription.toJSON()). Turning on again just refreshes it. */
export async function turnOnAlerts(subscription: unknown): Promise<AlertsResult> {
  const admin = await requireAdmin();

  const parsed = pushSubscriptionInput.safeParse(subscription);
  if (!parsed.success) {
    // So a browser whose push service isn't on the list (src/lib/alerts.ts) shows up in the log.
    console.warn("Alerts: refused a device whose push service is", pushServiceOf(subscription));
    return { ok: false, message: "This browser can't get alerts from the site. Try Chrome, Edge, Firefox or Safari." };
  }

  const { endpoint, keys } = parsed.data;
  const device = {
    p256dh: keys.p256dh,
    auth: keys.auth,
    label: deviceLabel((await headers()).get("user-agent") ?? ""),
    adminUserId: admin.id,
  };
  try {
    await db.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...device }, update: device });
  } catch (error) {
    console.error("Alerts: couldn't save a device,", describeError(error));
    return { ok: false, message: TRY_AGAIN };
  }

  revalidatePath("/admin");
  return { ok: true };
}

export async function turnOffAlerts(endpoint: unknown): Promise<AlertsResult> {
  await requireAdmin();
  if (!isEndpoint(endpoint)) return { ok: false, message: TRY_AGAIN };
  return removeWhere({ endpoint });
}

/** For a device that isn't to hand, such as a lost phone. */
export async function removeDevice(id: unknown): Promise<AlertsResult> {
  await requireAdmin();
  if (typeof id !== "string" || id.length === 0 || id.length > 40) return { ok: false, message: TRY_AGAIN };
  return removeWhere({ id });
}

async function removeWhere(where: { endpoint: string } | { id: string }): Promise<AlertsResult> {
  try {
    await db.pushSubscription.deleteMany({ where });
  } catch (error) {
    console.error("Alerts: couldn't remove a device,", describeError(error));
    return { ok: false, message: TRY_AGAIN };
  }
  revalidatePath("/admin");
  return { ok: true };
}

/** Sends a test alert to the device that asked, to check alerts reach it. */
export async function sendTestAlert(endpoint: unknown): Promise<AlertsResult> {
  await requireAdmin();
  if (!isEndpoint(endpoint)) return { ok: false, message: TRY_AGAIN };

  try {
    const delivery = await alertOneDevice(endpoint, {
      title: "Alerts are working",
      body: "New orders will show up like this. Tap one to open the order.",
      url: "/admin",
      tag: "test",
    });
    if (!delivery) return { ok: false, message: "This device isn't getting alerts any more. Turn them on again." };
    if (delivery.failed > 0) {
      // A device the push service has forgotten was removed: show that.
      revalidatePath("/admin");
      return { ok: false, message: "The alert couldn't be delivered. Turn alerts off and on again." };
    }
  } catch (error) {
    console.error("Alerts: couldn't send a test alert,", describeError(error));
    return { ok: false, message: "Couldn't send a test alert just now. Please try again in a moment." };
  }
  return { ok: true };
}
