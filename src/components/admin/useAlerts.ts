"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { removeDevice, sendTestAlert, turnOffAlerts, turnOnAlerts } from "@/app/admin/alerts/actions";
import type { AlertDevice } from "@/lib/alerts";

/**
 * The workings of the dashboard's alerts panel (AlertsPanel.tsx): what this
 * browser can do, whether it's signed up for alerts, and what each button
 * does. The browser asks for permission once, then hands over a subscription
 * that the server sends each new order to (src/lib/push.ts).
 */

export type Support = "checking" | "ready" | "blocked" | "needs-home-screen" | "unsupported" | "unavailable";
export type Note = { tone: "ok" | "error"; text: string } | null;

type BrowserState = { support: Support; subscription: PushSubscription | null; key: string | null };
type SetBrowser = Dispatch<SetStateAction<BrowserState>>;

const WORKER = "/admin-sw.js";
const SCOPE = "/admin";

/** `publicKey` is null when the server couldn't load the alert settings just now. */
export function useAlerts(publicKey: string | null, devices: AlertDevice[]) {
  const [browser, setBrowser] = useBrowser(publicKey);
  const { busy, note, run } = useTask();
  const { subscription, key } = browser;
  const isOn = subscription !== null && devices.some((device) => device.key === key);

  return {
    support: publicKey === null ? ("unavailable" as const) : browser.support,
    isOn,
    thisDevice: isOn ? key : null,
    busy,
    note,
    turnOn: () => run(() => (publicKey === null ? Promise.resolve(null) : turnOn(publicKey, setBrowser))),
    turnOff: () => run(() => turnOff(subscription, () => setBrowser((state) => ({ ...state, subscription: null })))),
    test: () => run(() => sendTest(subscription)),
    remove: (device: AlertDevice) => run(() => remove(device)),
  };
}

function useBrowser(publicKey: string | null): [BrowserState, SetBrowser] {
  const [browser, setBrowser] = useState<BrowserState>({ support: "checking", subscription: null, key: null });

  useEffect(() => {
    if (publicKey === null) return;
    let current = true;
    void checkBrowser().then((found) => {
      if (current) setBrowser(found);
    });
    return () => {
      current = false;
    };
  }, [publicKey]);

  return [browser, setBrowser];
}

/** One button's work at a time, with its result or failure as a note under the buttons. */
function useTask() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function run(task: () => Promise<Note>) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(await task());
    } catch (error) {
      setNote({ tone: "error", text: `That didn't work (${errorName(error)}). Please try again.` });
    } finally {
      setBusy(false);
    }
  }

  return { busy, note, run };
}

async function turnOn(publicKey: string, setBrowser: SetBrowser): Promise<Note> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    if (permission === "denied") setBrowser((state) => ({ ...state, support: "blocked" }));
    return { tone: "error", text: "Alerts weren't allowed, so they're still off." };
  }
  const subscribed = await subscribe(publicKey);
  const saved = await turnOnAlerts(subscribed.toJSON());
  if (!saved.ok) return { tone: "error", text: saved.message };
  setBrowser({ support: "ready", subscription: subscribed, key: await deviceKey(subscribed.endpoint) });
  return { tone: "ok", text: "Alerts are on for this device. Send a test to check one arrives." };
}

async function turnOff(subscription: PushSubscription | null, onOff: () => void): Promise<Note> {
  if (!subscription) return null;
  const removed = await turnOffAlerts(subscription.endpoint);
  if (!removed.ok) return { tone: "error", text: removed.message };
  await subscription.unsubscribe();
  onOff();
  return { tone: "ok", text: "Alerts are off for this device." };
}

async function sendTest(subscription: PushSubscription | null): Promise<Note> {
  if (!subscription) return null;
  const sent = await sendTestAlert(subscription.endpoint);
  return sent.ok ? { tone: "ok", text: "Sent. It should arrive in a few seconds." } : { tone: "error", text: sent.message };
}

async function remove(device: AlertDevice): Promise<Note> {
  const removed = await removeDevice(device.id);
  return removed.ok ? { tone: "ok", text: `${device.label} won't get alerts any more.` } : { tone: "error", text: removed.message };
}

/** What this browser can do, and whether it's already signed up for alerts. */
async function checkBrowser(): Promise<BrowserState> {
  const none = { subscription: null, key: null };
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const onHomeScreen = window.matchMedia("(display-mode: standalone)").matches;
  if (apple && !onHomeScreen) return { support: "needs-home-screen", ...none };
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return { support: "unsupported", ...none };
  }
  if (Notification.permission === "denied") return { support: "blocked", ...none };

  try {
    const registration = await navigator.serviceWorker.register(WORKER, { scope: SCOPE, updateViaCache: "none" });
    const subscription = await registration.pushManager.getSubscription();
    return { support: "ready", subscription, key: subscription ? await deviceKey(subscription.endpoint) : null };
  } catch {
    return { support: "unsupported", ...none };
  }
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(WORKER, { scope: SCOPE, updateViaCache: "none" });
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  return existing ?? registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

/** The same short name the server gives a device (subscriptionKey in src/lib/push.ts). */
async function deviceKey(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

/** The site's public key, from base64url text to the bytes the browser wants. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown error";
}
