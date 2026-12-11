import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";
import { socialLinks } from "@/lib/socials";
import { earliestWantedDate, MAX_DAYS_AHEAD, latestWantedDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * Everything the FAQ and order pages need in order to stop hard-coding the
 * client's open questions. `passwordHash`-style fields obviously don't live on
 * this model, but the shape is picked explicitly rather than spread, so a
 * future private setting can't leak by being added to the table.
 */
export async function GET() {
  const s = await getSettings();

  return NextResponse.json({
    leadTimeHours: s.leadTimeHours,
    minOrderEgp: s.minOrderEgp,
    bakeDays: { en: s.bakeDaysEn, ar: s.bakeDaysAr },
    orderCutOff: { en: s.orderCutOffEn, ar: s.orderCutOffAr },
    paymentNote: { en: s.paymentNoteEn, ar: s.paymentNoteAr },
    cityArea: { en: s.cityAreaEn, ar: s.cityAreaAr },
    whatsappNumber: s.whatsappNumber,
    instagramHandle: s.instagramHandle,
    facebookHandle: s.facebookHandle,
    tiktokHandle: s.tiktokHandle,
    youtubeHandle: s.youtubeHandle,
    // Ready-made links for every profile that's filled in, in display order.
    socials: socialLinks(s).map(({ platform, url, label }) => ({ platform, url, label })),
    accentColor: s.accentColor,
    // Saves every client re-deriving the lead-time arithmetic for date inputs.
    orderWindow: {
      earliest: earliestWantedDate(s.leadTimeHours),
      latest: latestWantedDate(),
      maxDaysAhead: MAX_DAYS_AHEAD,
    },
  });
}
