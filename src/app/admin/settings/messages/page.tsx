import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import type { Locale } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateOnly, earliestWantedDate } from "@/lib/dates";
import { BLANK_HELP, ORDER_BLANKS, withDefaults } from "@/lib/message-templates";
import { orderMessageValues, type PaymentDetails } from "@/lib/whatsapp";
import { BackLink } from "@/components/admin/BackLink";
import { MessagesForm } from "@/components/admin/MessagesForm";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "WhatsApp messages",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** A made-up order, so the previews show what a real message will look like. */
function sampleValues(locale: Locale, wantedDate: Date, payment: PaymentDetails) {
  return orderMessageValues(
    {
      orderNumber: 1234,
      customerName: "Nour Abdelrahman",
      wantedDate,
      slicing: "whole",
      status: "new",
      totalEgp: 480,
      locale,
      items: [{ quantity: 2, variant: { size: "large", product: { nameEn: "Classic Sourdough", nameAr: "ساوردو سادة" } } }],
    },
    payment,
  );
}

export default async function MessagesPage() {
  await requireAdmin();
  const settings = await getSettings();
  const payment = {
    walletNumber: settings.walletNumber,
    instapayHandle: settings.instapayHandle,
    instapayLink: settings.instapayLink,
  };
  const wantedDate = dateOnly(earliestWantedDate(settings.leadTimeHours));

  return (
    <>
      <AdminNav current="settings" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <BackLink href="/admin/settings">← Back to settings</BackLink>

        <div className="mx-auto max-w-[960px]">
          <p className="text-xs uppercase tracking-[0.2em] text-sand">Settings</p>
          <h1 className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink">WhatsApp messages</h1>
          <p className="mb-7 max-w-[620px] text-base leading-[1.7] text-body">
            Each order page has its message ready to send: tap <b className="font-medium">Open WhatsApp</b> and
            it&rsquo;s typed into the chat. Customers get it in the language they ordered in. Payment details come
            from <Link href="/admin/settings">Settings</Link>.
          </p>

          <section className="mb-[22px] rounded-admin border border-line bg-card p-6">
            <h2 className="font-serif text-[25px] text-ink">Blanks</h2>
            <p className="mt-1 mb-4 text-base leading-[1.7] text-body">
              A word in curly brackets is filled in from the order. If every blank on a line is empty, the line is
              left out. For example, a line with {"{instapay_link}"} only shows once you&rsquo;ve added an InstaPay
              link.
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px] max-sm:grid-cols-1 max-sm:gap-y-0">
              {ORDER_BLANKS.map((blank) => (
                <Fragment key={blank}>
                  <dt className="font-mono text-ink max-sm:mt-2">{`{${blank}}`}</dt>
                  <dd className="text-body">{BLANK_HELP[blank]}</dd>
                </Fragment>
              ))}
            </dl>
          </section>

          <MessagesForm
            templates={withDefaults(settings.messageTemplates)}
            sample={{
              en: sampleValues("en", wantedDate, payment),
              ar: sampleValues("ar", wantedDate, payment),
            }}
          />
        </div>
      </div>
    </>
  );
}
