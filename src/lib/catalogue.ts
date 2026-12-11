import { z } from "zod";

/**
 * Catalogue rules shared by the admin product screens and their Server
 * Actions. Pure — no database — so they're unit-tested directly.
 */

/** Photos are stored in Postgres, so keep each loaf's gallery modest. */
export const MAX_PHOTOS_PER_PRODUCT = 8;

/**
 * Longest edge a stored photo is scaled to — about twice the widest slot the
 * site shows one in. The admin's browser shrinks to this before uploading, and
 * the server enforces it regardless.
 */
export const PHOTO_MAX_EDGE = 1600;

/** Largest file the server will accept, before it's re-encoded. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export const MAX_PRICE_EGP = 100_000;

const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

/**
 * "six flavours", "one flavour", "14 flavours". The homepage copy used to say
 * "Six flavours" outright, which stops being true the moment a loaf is added
 * or hidden from the admin.
 */
export function flavoursPhrase(count: number): string {
  const word = NUMBER_WORDS[count] ?? String(count);
  return `${word} ${count === 1 ? "flavour" : "flavours"}`;
}

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Large & mini" above a loaf's name, or the one size it's on sale in. */
export function sizesLabel(sizes: readonly string[]): string {
  const hasLarge = sizes.includes("large");
  const hasMini = sizes.includes("mini");
  if (hasMini && !hasLarge) return "Mini loaf";
  if (hasLarge && !hasMini) return "Large loaf";
  return "Large & mini";
}

/**
 * The catalogue in a phrase, for the homepage and the site description:
 * "Six flavours, two sizes". Counts what's actually on sale, so it stays true
 * when a loaf is added or hidden, or a size is taken off sale everywhere.
 * Null when nothing is on sale, so callers leave the phrase out rather than
 * printing "Zero flavours".
 */
export function catalogueSummary(
  products: readonly { variants: readonly { size: string }[] }[],
): string | null {
  if (products.length === 0) return null;
  const flavours = capitalise(flavoursPhrase(products.length));
  const sizes = new Set(products.flatMap((p) => p.variants.map((v) => v.size))).size;
  return sizes > 1 ? `${flavours}, ${NUMBER_WORDS[sizes] ?? sizes} sizes` : flavours;
}

/**
 * URL slug for a new loaf, in the style of the seeded ones: "Whole Wheat
 * Sourdough" -> "whole-wheat". Fixed once created, because product links get
 * shared on Instagram and WhatsApp and must keep working after a rename.
 */
export function slugify(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // combining accents: é -> e
    .toLowerCase()
    .replace(/['’]/g, "") // za'atar -> zaatar
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

  const withoutSuffix = base.replace(/-?sourdough$/, "");
  return withoutSuffix || base || "loaf";
}

export type PhotoMove = "make-main" | "move-earlier" | "move-later";

/**
 * The gallery order after moving one photo, or null if it can't move that way
 * (already first or last, or deleted in another tab meanwhile). The first
 * photo is the loaf's main one.
 */
export function movePhoto(ids: readonly string[], id: string, move: PhotoMove): string[] | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;

  const to = move === "make-main" ? 0 : move === "move-earlier" ? from - 1 : from + 1;
  if (to < 0 || to >= ids.length || to === from) return null;

  const others = ids.filter((other) => other !== id);
  return [...others.slice(0, to), id, ...others.slice(to)];
}

/** `slug`, or `slug-2`, `slug-3`… if it's taken. */
export function uniqueSlug(slug: string, taken: Set<string>): string {
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n++) {
    const candidate = `${slug}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

// ---------------------------------------------------------------------------
// Product form
// ---------------------------------------------------------------------------

/** Arabic-Indic (٠–٩) and Persian (۰–۹) digits, from an Arabic keyboard. */
function westernDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/** Whole EGP, like the printed price list. Blank means "no price". */
const price = z.string().transform((raw, ctx) => {
  // Thousands separators and spaces, Latin or Arabic: "1,200", "1 200", "١٬٢٠٠".
  const cleaned = westernDigits(raw).replace(/[\s,،٬]/g, "");
  if (cleaned === "") return null;

  if (!/^\d+$/.test(cleaned)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Use whole pounds, e.g. 180" });
    return z.NEVER;
  }
  const value = Number(cleaned);
  if (value < 1 || value > MAX_PRICE_EGP) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a price between 1 and 100,000 EGP" });
    return z.NEVER;
  }
  return value;
});

/** An unticked checkbox isn't submitted at all, so anything but "on" is off. */
const checkbox = z.unknown().transform((v) => v === "on" || v === "true" || v === true);

const name = z
  .string()
  .trim()
  .min(2, "Please enter a name")
  .max(80, "Keep it under 80 characters");

/**
 * The loaf's web address is made from its English name, so an Arabic name in
 * the English box would leave it with no address of its own.
 */
const englishName = name.refine((value) => /[a-z]/i.test(value.normalize("NFKD")), {
  message: "Please type the English name in English letters. The loaf's web address is made from it.",
});

const copy = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);

export const productInput = z
  .object({
    nameEn: englishName,
    nameAr: name,
    descriptionEn: copy(1000),
    descriptionAr: copy(1000),
    ingredientsEn: copy(500),
    ingredientsAr: copy(500),
    largePrice: price,
    miniPrice: price,
    largeOnSale: checkbox,
    miniOnSale: checkbox,
    isActive: checkbox,
  })
  .superRefine((input, ctx) => {
    if (input.largeOnSale && input.largePrice === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["largePrice"],
        message: "Enter a price, or untick “On sale”",
      });
    }
    if (input.miniOnSale && input.miniPrice === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["miniPrice"],
        message: "Enter a price, or untick “On sale”",
      });
    }
    // Otherwise the loaf would appear with nothing to add to the basket.
    if (input.isActive && !input.largeOnSale && !input.miniOnSale) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isActive"],
        message: "Put at least one size on sale before showing this loaf on the website",
      });
    }
  });

export type ProductInput = z.infer<typeof productInput>;

/** The fields the product form submits, in the order they appear. */
export const PRODUCT_FIELDS = [
  "largePrice",
  "largeOnSale",
  "miniPrice",
  "miniOnSale",
  "isActive",
  "nameEn",
  "nameAr",
  "descriptionEn",
  "descriptionAr",
  "ingredientsEn",
  "ingredientsAr",
] as const satisfies readonly (keyof ProductInput)[];

/** Photo description, read by screen readers and search engines. */
export const photoAltInput = z.string().trim().max(200, "Keep it under 200 characters");

// ---------------------------------------------------------------------------
// Deleting a loaf
// ---------------------------------------------------------------------------

/** The warning before a loaf is deleted: what goes with it, and that it's for good. */
export function loafDeletionWarning(name: string, photoCount: number): string {
  const photos = photoCount === 0 ? "" : photoCount === 1 ? ", its photo" : `, its ${photoCount} photos`;
  return `${name}${photos} and its prices will be deleted from the website and from the admin. This can't be undone.`;
}

/**
 * Why a loaf can't be deleted, or null when it can. Orders show a loaf's name
 * and size from the loaf's own records, so one that's been ordered stays;
 * hiding it takes it off the website instead, and deletes nothing.
 */
export function loafDeleteBlocker(orders: number): string | null {
  if (orders <= 0) return null;
  const inOrders = orders === 1 ? "an order" : `${orders} orders`;
  return (
    `It's in ${inOrders}, so it can't be deleted: the orders still show its name and size. ` +
    "To take it off the website, untick “Show this loaf on the website” instead."
  );
}
