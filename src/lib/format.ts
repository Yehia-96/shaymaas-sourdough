import type { LoafSize, Locale } from "@prisma/client";

/**
 * Prices are whole EGP and always render in Western digits, in both
 * languages — matching the client's printed price list. Arabic *prose* uses
 * Arabic-Indic digits; prices never do.
 */
export function formatEgp(amount: number): string {
  return amount.toLocaleString("en-US");
}

/** Human order reference, e.g. 1042 -> "#1042". */
export function orderReference(orderNumber: number): string {
  return `#${orderNumber}`;
}

export const SIZE_LABEL: Record<LoafSize, { en: string; ar: string; grams: string }> = {
  large: { en: "Large", ar: "كبير", grams: "800–1000 g" },
  mini: { en: "Mini", ar: "ميني", grams: "400–500 g" },
};

/**
 * The printed price list names minis separately ("Mini Classic Sourdough" /
 * "ميني ساوردو سادة") rather than treating size as a modifier, so derive the
 * same prefix instead of storing a second set of names.
 */
export function variantName(
  productName: { nameEn: string; nameAr: string },
  size: LoafSize,
  locale: Locale,
): string {
  const base = locale === "ar" ? productName.nameAr : productName.nameEn;
  if (size === "large") return base;
  return locale === "ar" ? `ميني ${base}` : `Mini ${base}`;
}

/** Admin lists mask the middle of the number: +20 1•• ••• ••42 */
export function maskPhone(e164: string): string {
  const tail = e164.slice(-2);
  return `+20 1•• ••• ••${tail}`;
}

/** "Fri 7 Aug" — the format the dashboard and order rows use. */
export function formatWantedDate(date: Date, locale: Locale = "en"): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Cairo",
  }).format(date);
}
