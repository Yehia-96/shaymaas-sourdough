"use client";

import { useActionState } from "react";
import { updateSettings, type SettingsFormState } from "@/app/admin/settings/actions";
import { AdminSection as Section } from "./AdminSection";
import { TextInput } from "./fields";
import { SaveBar, useFocusFirstInvalid, useGuardedSubmit } from "./SaveBar";

/**
 * The bakery's settings.
 *
 * Grouped by what the baker is actually deciding rather than by database
 * column. Anything left blank keeps showing as the design's orange [TBC]
 * marker on the public pages, so a half-filled form degrades honestly.
 */

export type SettingsValues = {
  leadTimeHours: number;
  minOrderEgp: number | null;
  walletNumber: string;
  instapayHandle: string;
  instapayLink: string;
  paymentNoteEn: string;
  paymentNoteAr: string;
  bakeDaysEn: string;
  bakeDaysAr: string;
  orderCutOffEn: string;
  orderCutOffAr: string;
  whatsappNumber: string;
  instagramHandle: string;
  facebookHandle: string;
  tiktokHandle: string;
  youtubeHandle: string;
  cityAreaEn: string;
  cityAreaAr: string;
  accentColor: string;
};

type SectionProps = { values: SettingsValues; errors: Record<string, string> };

const INITIAL: SettingsFormState = { status: "idle", errors: {} };

/** For web addresses and codes: kept exactly as typed, with no capitals or corrections. */
const AS_TYPED = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export function SettingsForm({ values }: { values: SettingsValues }) {
  const [state, formAction, pending] = useActionState(updateSettings, INITIAL);
  const form = useFocusFirstInvalid(state);
  const handleSubmit = useGuardedSubmit(formAction, pending, state);
  const props = { values, errors: state.errors };

  // noValidate: the server is the authority on what's acceptable, and a
  // native browser tooltip would block submit without ever showing our styled,
  // announced error messages.
  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="grid gap-[22px]">
      <PaymentSection {...props} />
      <OrderingSection {...props} />
      <ContactSection {...props} />
      <SocialSection {...props} />
      <Section title="Look" description="The colour used for links and highlights across the website.">
        <TextInput
          name="accentColor"
          label="Accent colour"
          value={values.accentColor}
          error={state.errors.accentColor}
          hint="A six-digit hex colour"
          input={{ ...AS_TYPED, placeholder: "#b4643c" }}
        />
      </Section>

      <SaveBar label="Save settings" pending={pending} state={state} />
    </form>
  );
}

function PaymentSection({ values: v, errors: e }: SectionProps) {
  return (
    <Section
      title="Payment"
      description="Where customers send money to confirm an order. These go straight into the WhatsApp message, so write them exactly as a customer should read them."
    >
      <TextInput
        name="walletNumber"
        label="Mobile wallet number"
        value={v.walletNumber}
        error={e.walletNumber}
        input={{ inputMode: "tel", placeholder: "010 1234 5678" }}
      />
      <TextInput
        name="instapayHandle"
        label="InstaPay address"
        value={v.instapayHandle}
        error={e.instapayHandle}
        input={{ placeholder: "shaymaa@instapay" }}
      />
      <TextInput
        name="instapayLink"
        label="InstaPay payment link"
        value={v.instapayLink}
        error={e.instapayLink}
        wide
        hint="In the InstaPay app, make a payment link and paste it here. Customers can tap it in the WhatsApp message to pay."
        input={{ ...AS_TYPED, inputMode: "url", placeholder: "https://ipn.eg/S/…" }}
      />
      <TextInput
        name="paymentNoteEn"
        label="Payment note shown to customers (English)"
        value={v.paymentNoteEn}
        error={e.paymentNoteEn}
        wide
        input={{ placeholder: "by wallet or InstaPay to confirm your order" }}
      />
      <TextInput name="paymentNoteAr" label="Payment note (Arabic)" value={v.paymentNoteAr} error={e.paymentNoteAr} wide arabic />
    </Section>
  );
}

function OrderingSection({ values: v, errors: e }: SectionProps) {
  return (
    <Section
      title="Ordering"
      description="How much notice you need, and when you bake. These drive the date picker at checkout and the FAQ."
    >
      <TextInput
        name="leadTimeHours"
        label="Notice needed (hours)"
        value={v.leadTimeHours}
        error={e.leadTimeHours}
        input={{ type: "number", min: 12, max: 168, step: 12 }}
      />
      <TextInput
        name="minOrderEgp"
        label="Minimum order (EGP, blank for none)"
        value={v.minOrderEgp}
        error={e.minOrderEgp}
        input={{ type: "number", min: 0, step: 10, placeholder: "No minimum" }}
      />
      <TextInput
        name="bakeDaysEn"
        label="Bake days (English)"
        value={v.bakeDaysEn}
        error={e.bakeDaysEn}
        input={{ placeholder: "Thursdays & Sundays" }}
      />
      <TextInput name="bakeDaysAr" label="Bake days (Arabic)" value={v.bakeDaysAr} error={e.bakeDaysAr} arabic />
      <TextInput
        name="orderCutOffEn"
        label="Order cut-off (English)"
        value={v.orderCutOffEn}
        error={e.orderCutOffEn}
        input={{ placeholder: "Wednesday 6pm" }}
      />
      <TextInput name="orderCutOffAr" label="Order cut-off (Arabic)" value={v.orderCutOffAr} error={e.orderCutOffAr} arabic />
    </Section>
  );
}

function ContactSection({ values: v, errors: e }: SectionProps) {
  return (
    <Section
      title="Contact"
      description="Shown on the contact page. The WhatsApp number also becomes a tap-to-chat link there and in the footer of every page."
    >
      <TextInput
        name="whatsappNumber"
        label="WhatsApp number"
        value={v.whatsappNumber}
        error={e.whatsappNumber}
        wide
        input={{ type: "tel", inputMode: "tel", placeholder: "010 1234 5678" }}
      />
      <TextInput
        name="cityAreaEn"
        label="Based in (English)"
        value={v.cityAreaEn}
        error={e.cityAreaEn}
        input={{ placeholder: "Maadi, Cairo" }}
      />
      <TextInput name="cityAreaAr" label="Based in (Arabic)" value={v.cityAreaAr} error={e.cityAreaAr} arabic />
    </Section>
  );
}

function SocialSection({ values: v, errors: e }: SectionProps) {
  return (
    <Section
      title="Social media"
      description="Paste the link to each profile, or just type the @username. Leave a box empty to hide that link. Filled-in profiles appear in the footer of every page and on the contact page."
    >
      <TextInput
        name="instagramHandle"
        label="Instagram"
        value={v.instagramHandle}
        error={e.instagramHandle}
        hint="e.g. instagram.com/yourbakery or @yourbakery"
        input={AS_TYPED}
      />
      <TextInput
        name="facebookHandle"
        label="Facebook"
        value={v.facebookHandle}
        error={e.facebookHandle}
        hint="Your page's link, e.g. facebook.com/yourbakery"
        input={AS_TYPED}
      />
      <TextInput
        name="tiktokHandle"
        label="TikTok"
        value={v.tiktokHandle}
        error={e.tiktokHandle}
        hint="e.g. tiktok.com/@yourbakery or @yourbakery"
        input={AS_TYPED}
      />
      <TextInput
        name="youtubeHandle"
        label="YouTube"
        value={v.youtubeHandle}
        error={e.youtubeHandle}
        hint="Your channel's link, e.g. youtube.com/@yourbakery"
        input={AS_TYPED}
      />
    </Section>
  );
}
