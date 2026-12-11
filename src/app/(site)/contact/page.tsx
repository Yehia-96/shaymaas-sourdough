import type { Metadata } from "next";
import { getSettings, isTbc } from "@/lib/settings";
import { formatEgyptianMobile } from "@/lib/phone";
import { socialLinks } from "@/lib/socials";
import { whatsappLink } from "@/lib/whatsapp";
import { ContactForm } from "@/components/forms/ContactForm";

/**
 * Screen 7 — Contact.
 *
 * WhatsApp number and city are still open questions, so both come from
 * SiteSettings and show the design's [TBC] marker until answered.
 *
 * The design's "Instagram & Facebook" tile lists whichever profiles are filled
 * in at /admin/settings, and is titled after them. A blank profile isn't an
 * open question — the bakery may just not be on that platform — so it's left
 * out rather than shown as [TBC].
 */

/** "Instagram", "Instagram & Facebook", "Instagram, Facebook & TikTok". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}

export const metadata: Metadata = {
  title: "Contact",
  description: "Questions about a flavour, a delivery, or a big order — message Shaymaa directly.",
};

export default async function ContactPage() {
  const settings = await getSettings();
  const hasWhatsapp = !isTbc(settings.whatsappNumber);
  const socials = socialLinks(settings);

  return (
    <div className="px-11 pt-12 pb-16 max-md:px-5">
      <h1 className="mb-2 font-serif text-section font-normal text-ink">Say hello</h1>
      <p lang="ar" className="mb-8 text-xl text-faint">
        تواصل معنا
      </p>

      <div className="grid grid-cols-[1fr_1fr] items-start gap-[34px] max-lg:grid-cols-1">
        <div>
          <p className="max-w-[440px] text-[17px] leading-[1.75] text-body">
            Questions about a flavour, a delivery, or a big order — message us and Shaymaa will
            answer herself.
          </p>

          <div className="mt-7 grid gap-4">
            <div className="rounded-tile bg-panel p-5">
              <b className="mb-1 block font-medium text-ink">WhatsApp</b>
              {hasWhatsapp ? (
                <a
                  // wa.me with a prefilled message: the way customers will
                  // actually get in touch, and it costs nothing to support.
                  href={whatsappLink(
                    settings.whatsappNumber,
                    "Hi Shaymaa! I'd like to ask about your sourdough.",
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-body"
                >
                  {formatEgyptianMobile(settings.whatsappNumber)}
                </a>
              ) : (
                <span className="tbc">[phone number TBC]</span>
              )}
            </div>

            {socials.length > 0 && (
              <div className="rounded-tile bg-panel p-5">
                <b className="mb-1 block font-medium text-ink">
                  {joinNames(socials.map((s) => s.name))}
                </b>
                <ul className="grid gap-1">
                  {socials.map((social) => (
                    <li key={social.platform}>
                      <a href={social.url} target="_blank" rel="noopener noreferrer" className="text-body">
                        {/* With one profile the heading already names it. */}
                        {socials.length > 1 && <span className="text-muted">{social.name} · </span>}
                        {social.label}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-tile bg-panel p-5">
              <b className="mb-1 block font-medium text-ink">Based in</b>
              {isTbc(settings.cityAreaEn) ? (
                <span className="tbc">[city / area TBC]</span>
              ) : (
                <span className="text-body">{settings.cityAreaEn}</span>
              )}
            </div>
          </div>
        </div>

        <ContactForm />
      </div>
    </div>
  );
}
