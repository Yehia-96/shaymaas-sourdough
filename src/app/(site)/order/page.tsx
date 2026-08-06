import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { earliestWantedDate, latestWantedDate } from "@/lib/dates";
import { Checkout } from "@/components/order/Checkout";

export const metadata: Metadata = {
  title: "Your order",
  description: "Choose your loaves and send an order request. Nothing is charged online.",
  // A basket page has nothing to index and shouldn't compete with the
  // catalogue pages in search results.
  robots: { index: false, follow: true },
};

/**
 * Screen 4 — checkout.
 *
 * Dynamic rather than static: the acceptable date window is relative to "now",
 * so a prerendered copy would go stale overnight and start offering dates the
 * API would then reject.
 */
export const dynamic = "force-dynamic";

export default async function OrderPage() {
  const settings = await getSettings();

  return (
    <Checkout
      leadTimeHours={settings.leadTimeHours}
      orderWindow={{
        earliest: earliestWantedDate(settings.leadTimeHours),
        latest: latestWantedDate(),
      }}
      paymentNote={settings.paymentNoteEn}
    />
  );
}
