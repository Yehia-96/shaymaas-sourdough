import "server-only";

import { pulse, type Arrival } from "./pulse";
import { alertEveryDevice } from "./push";
import { getNotifier, type Notification } from "./notify";
import { describeError } from "./errors";
import { busyAlert, createAlertGate, type PushAlert } from "./alerts";

/** Up to ten phone alerts in any ten minutes; more than that, one summary instead. */
const ALERT_LIMIT = { limit: 10, windowMs: 10 * 60_000 };

const holder = globalThis as unknown as { shaymaasAlertGate?: ReturnType<typeof createAlertGate> };
const alertGate = () => (holder.shaymaasAlertGate ??= createAlertGate(ALERT_LIMIT));

/**
 * Tells the baker a new order or custom request came in: the dashboard if
 * it's open (it asks the pulse every few seconds), every phone and computer
 * with alerts turned on, and the server log or webhook (src/lib/notify.ts).
 *
 * The routes run this after the customer has had their answer. It never
 * throws: the order is saved by then, and an alert that fails must not turn
 * into an error for the customer.
 */
export async function announce(arrival: Arrival, alert: PushAlert, notification: Notification): Promise<void> {
  pulse().record(arrival);

  const results = await Promise.allSettled([pushAlert(alert), getNotifier().send(notification)]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error(`Couldn't send every alert for ${alert.title},`, describeError(result.reason));
    }
  }
}

/** This arrival's alert, a summary in its place during a burst, or nothing (see createAlertGate). */
function pushAlert(alert: PushAlert): Promise<unknown> {
  switch (alertGate().admit()) {
    case "send":
      return alertEveryDevice(alert);
    case "summarize":
      return alertEveryDevice(busyAlert());
    case "skip":
      return Promise.resolve();
  }
}
