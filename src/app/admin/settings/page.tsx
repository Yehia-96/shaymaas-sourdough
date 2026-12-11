import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { BackLink } from "@/components/admin/BackLink";
import { SettingsForm } from "@/components/admin/SettingsForm";

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getSettings();

  return (
    <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
      <BackLink href="/admin">← Back to the dashboard</BackLink>

      <div className="mx-auto max-w-[860px]">
        <p className="text-xs uppercase tracking-[0.2em] text-sand">Internal</p>
        <h1 className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink">Settings</h1>
        <p className="mb-7 max-w-[560px] text-base leading-[1.7] text-body">
          Anything left blank shows on the site as an orange{" "}
          <span className="tbc">[TBC]</span> marker instead of a wrong answer. Changes take effect
          straight away — no deploy.
        </p>

        <SettingsForm
          values={{
            leadTimeHours: settings.leadTimeHours,
            minOrderEgp: settings.minOrderEgp,
            walletNumber: settings.walletNumber,
            instapayHandle: settings.instapayHandle,
            paymentNoteEn: settings.paymentNoteEn,
            paymentNoteAr: settings.paymentNoteAr,
            bakeDaysEn: settings.bakeDaysEn,
            bakeDaysAr: settings.bakeDaysAr,
            orderCutOffEn: settings.orderCutOffEn,
            orderCutOffAr: settings.orderCutOffAr,
            whatsappNumber: settings.whatsappNumber,
            instagramHandle: settings.instagramHandle,
            facebookHandle: settings.facebookHandle,
            tiktokHandle: settings.tiktokHandle,
            youtubeHandle: settings.youtubeHandle,
            cityAreaEn: settings.cityAreaEn,
            cityAreaAr: settings.cityAreaAr,
            accentColor: settings.accentColor,
          }}
        />
      </div>
    </div>
  );
}
