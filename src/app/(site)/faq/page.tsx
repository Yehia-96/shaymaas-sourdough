import type { Metadata } from "next";
import Link from "next/link";
import { getSettings, isTbc, type Settings } from "@/lib/settings";
import { SLICING_ENABLED } from "@/lib/features";

/**
 * Screen 6 — Ordering & FAQ.
 *
 * Every number and policy on this page is one of the client's open questions,
 * so nothing here is written into the markup: the answers come from
 * SiteSettings and anything still unanswered renders as the design's orange
 * [TBC] marker. When Shaymaa answers, she edits a row — no deploy.
 */

export const metadata: Metadata = {
  title: "Ordering & FAQ",
  description:
    "How far ahead to order, keeping your bread fresh, what's in it, and how to pay.",
};

/** The orange mono placeholder from the design. */
function Tbc({ children }: { children: React.ReactNode }) {
  return <span className="tbc">[{children}]</span>;
}

type Entry = {
  question: string;
  answer: React.ReactNode;
  /** Some answers carry an Arabic line, per the design. */
  ar?: string;
};

function entries(settings: Settings): Entry[] {
  return [
    {
      question: "How far ahead should I order?",
      answer: (
        <>
          Everything is baked to order, so we need {settings.leadTimeHours} hours&rsquo; notice.
          Orders for a given bake day close{" "}
          {isTbc(settings.orderCutOffEn) ? <Tbc>cut-off TBC</Tbc> : settings.orderCutOffEn}.
        </>
      ),
      ar: `كل الطلبات تُخبز عند الطلب — نحتاج مهلة ٤٨ ساعة.`,
    },
    {
      question: "Is there a minimum order?",
      answer: settings.minOrderEgp ? (
        <>
          {settings.minOrderEgp} EGP — mini loaves count toward it.
        </>
      ) : (
        <>
          <Tbc>minimum TBC</Tbc> — mini loaves count toward it.
        </>
      ),
    },
    // Only worth asking while slicing is on offer.
    ...(SLICING_ENABLED
      ? [
          {
            question: "Can I have it sliced?",
            answer: (
              <>Yes — sliced upon request, at no extra cost. Choose whole or sliced at checkout.</>
            ),
            ar: "تقطيع عند الطلب",
          },
        ]
      : []),
    {
      question: "How do I keep it fresh?",
      answer: (
        <>
          Keep it cut-side down in a paper or cloth bag for up to three days. To keep longer, slice
          and freeze up to a month, then toast from frozen.
        </>
      ),
    },
    {
      question: "What’s in the bread?",
      answer: (
        <>
          Flour, water, salt and our own sourdough starter — plus whatever the flavour names say. No
          commercial yeast, no preservatives.
        </>
      ),
    },
    {
      question: "How do I pay?",
      answer: isTbc(settings.paymentNoteEn) ? (
        <Tbc>cash on delivery / InstaPay / wallet — confirm</Tbc>
      ) : (
        settings.paymentNoteEn
      ),
    },
  ];
}

export default async function FaqPage() {
  const settings = await getSettings();
  const faqs = entries(settings);

  // Only mention the bracket convention while brackets are actually showing.
  const anyUnanswered =
    isTbc(settings.orderCutOffEn) ||
    isTbc(settings.paymentNoteEn) ||
    isTbc(settings.bakeDaysEn) ||
    settings.minOrderEgp === null;

  return (
    <div className="px-11 pt-12 pb-16 max-md:px-5">
      <h1 className="mb-2 font-serif text-section font-normal text-ink">Ordering &amp; FAQ</h1>
      <p className="mb-[34px] text-base text-body">
        Everything about ordering and keeping your bread fresh.{" "}
        {anyUnanswered && <span className="tbc">[bracketed items need your real details]</span>}
      </p>

      <div className="grid grid-cols-[1fr_340px] items-start gap-[34px] max-lg:grid-cols-1">
        <div className="overflow-hidden rounded-card border border-line bg-card">
          {faqs.map((entry, i) => (
            <section
              key={entry.question}
              className={`px-[26px] py-[22px] ${i > 0 ? "border-t border-line-soft" : ""}`}
            >
              <h2 className="mb-[6px] font-serif text-card text-ink">{entry.question}</h2>
              <div className="text-base leading-[1.7] text-body">{entry.answer}</div>
              {entry.ar && (
                <p lang="ar" className="mt-2 text-base text-muted">
                  {entry.ar}
                </p>
              )}
            </section>
          ))}
        </div>

        <aside className="rounded-card bg-panel p-[26px]">
          <h2 className="mb-[14px] font-serif text-card text-ink">Bake days</h2>
          <div className="flex justify-between gap-4 border-b border-line-panel py-[10px] text-base text-body">
            <span>Order by</span>
            {isTbc(settings.orderCutOffEn) ? (
              <Tbc>TBC</Tbc>
            ) : (
              <span className="text-right">{settings.orderCutOffEn}</span>
            )}
          </div>
          <div className="flex justify-between gap-4 py-[10px] text-base text-body">
            <span>We bake</span>
            {isTbc(settings.bakeDaysEn) ? (
              <Tbc>TBC</Tbc>
            ) : (
              <span className="text-right">{settings.bakeDaysEn}</span>
            )}
          </div>
          <Link
            href="/order"
            className="mt-[18px] block rounded-full bg-dark py-[14px] text-center text-base font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
          >
            Start an order
          </Link>
        </aside>
      </div>
    </div>
  );
}
