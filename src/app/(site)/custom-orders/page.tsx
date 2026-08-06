import type { Metadata } from "next";
import Image from "next/image";
import { getSettings, isTbc } from "@/lib/settings";
import { earliestWantedDate, latestWantedDate } from "@/lib/dates";
import { SLICING_ENABLED } from "@/lib/features";
import { CustomOrderForm } from "@/components/forms/CustomOrderForm";

export const metadata: Metadata = {
  title: "Custom orders",
  description:
    "Bread for gatherings, gifts and cafés. Larger quantities, flavour mixes, gift wrapping or a standing weekly order.",
};

/** The date window is relative to now, so this can't be prerendered. */
export const dynamic = "force-dynamic";

const CARDS = [
  {
    title: "Gatherings",
    // The only remaining place that *promised* slicing, so it follows the flag
    // too. Custom work is quoted individually, but advertising a service the
    // site has withdrawn is still a promise it can't keep.
    body: SLICING_ENABLED
      ? "Mixed baskets of large and mini loaves, sliced and ready to serve."
      : "Mixed baskets of large and mini loaves, ready to serve.",
  },
  {
    title: "Gifting",
    body: "Wrapped mini loaves with a handwritten note — popular in threes.",
  },
  {
    title: "Cafés & kitchens",
    // No full stop: the sentence finishes after the placeholder below.
    body: "Standing weekly bakes at wholesale rates",
    /** Wholesale pricing is a v2 item and still unpriced. */
    tbc: "rates TBC",
  },
] as const;

export default async function CustomOrdersPage() {
  const settings = await getSettings();

  return (
    <div className="px-11 pt-12 pb-16 max-md:px-5">
      <section className="grid grid-cols-[1.1fr_1fr] items-center gap-10 rounded-panel bg-panel p-10 max-lg:grid-cols-1 max-md:p-6">
        <div>
          <h1 className="mb-3 font-serif text-panel font-normal leading-[1.15] text-ink">
            Bread for gatherings, gifts and cafés.
          </h1>
          <p className="mb-[10px] max-w-[460px] text-[17px] leading-[1.7] text-body">
            Larger quantities, flavour mixes, gift wrapping, or a standing weekly order. Tell us what
            you need and we&rsquo;ll come back with a plan and a price.
          </p>
          <p lang="ar" className="text-base leading-[1.9] text-muted">
            طلبات خاصة · للمناسبات والهدايا والكافيهات
          </p>
        </div>
        <div className="relative h-[280px] overflow-hidden rounded-card max-md:h-[200px]">
          <Image
            src="/images/custom-orders.jpg"
            alt="An assortment of sourdough loaves"
            fill
            sizes="(max-width: 1024px) 100vw, 45vw"
            priority
            className="object-cover"
          />
        </div>
      </section>

      <div className="mt-10 grid grid-cols-3 gap-[22px] max-md:grid-cols-1">
        {CARDS.map((card) => (
          <div key={card.title} className="rounded-card border border-line p-6">
            <h2 className="font-serif text-[22px] text-ink">{card.title}</h2>
            <p className="mt-2 text-[15px] leading-[1.6] text-body">
              {card.body}
              {/* Only the wholesale card ends on a placeholder, so it's the
                  only one whose full stop comes after the marker. */}
              {"tbc" in card && card.tbc && (
                <>
                  {" "}
                  <span className="tbc">[{card.tbc}]</span>.
                </>
              )}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-10 max-w-[760px]">
        <CustomOrderForm
          leadTimeHours={settings.leadTimeHours}
          orderWindow={{
            earliest: earliestWantedDate(settings.leadTimeHours),
            latest: latestWantedDate(),
          }}
        />
        {isTbc(settings.whatsappNumber) && (
          <p className="mt-3 text-[15px] text-muted">
            Prefer to talk it through? WhatsApp <span className="tbc">[phone number TBC]</span>.
          </p>
        )}
      </div>
    </div>
  );
}
