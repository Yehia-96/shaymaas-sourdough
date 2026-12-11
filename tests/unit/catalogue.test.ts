import { test } from "node:test";
import assert from "node:assert/strict";
import {
  slugify,
  uniqueSlug,
  flavoursPhrase,
  capitalise,
  catalogueSummary,
  sizesLabel,
  movePhoto,
  productInput,
  photoAltInput,
  loafDeletionWarning,
  loafDeleteBlocker,
} from "../../src/lib/catalogue";

test("slugify follows the existing slugs: lowercase, hyphens, no trailing 'Sourdough'", () => {
  assert.equal(slugify("Classic Sourdough"), "classic");
  assert.equal(slugify("Whole Wheat Sourdough"), "whole-wheat");
  assert.equal(slugify("Sun-dried Tomato & Cheese Sourdough"), "sun-dried-tomato-cheese");
  assert.equal(slugify("Za'atar & Olive Oil"), "zaatar-olive-oil");
  assert.equal(slugify("  Crème Brûlée  "), "creme-brulee");
  assert.equal(slugify("Sourdough"), "sourdough");
});

test("slugify falls back to a usable slug when nothing latin is left", () => {
  assert.equal(slugify("خبز"), "loaf");
  assert.equal(slugify("!!!"), "loaf");
});

test("uniqueSlug numbers a slug that is already taken", () => {
  assert.equal(uniqueSlug("rosemary", new Set()), "rosemary");
  assert.equal(uniqueSlug("rosemary", new Set(["rosemary"])), "rosemary-2");
  assert.equal(uniqueSlug("rosemary", new Set(["rosemary", "rosemary-2"])), "rosemary-3");
});

test("flavoursPhrase spells out small counts and handles one", () => {
  assert.equal(flavoursPhrase(6), "six flavours");
  assert.equal(flavoursPhrase(1), "one flavour");
  assert.equal(flavoursPhrase(12), "twelve flavours");
  assert.equal(flavoursPhrase(14), "14 flavours");
});

test("capitalise upper-cases only the first letter", () => {
  assert.equal(capitalise("six flavours"), "Six flavours");
  assert.equal(capitalise("14 flavours"), "14 flavours");
  assert.equal(capitalise(""), "");
});

const loaf = (...sizes: string[]) => ({ variants: sizes.map((size) => ({ size })) });

test("catalogueSummary keeps the original copy while all six loaves come in both sizes", () => {
  const six = Array.from({ length: 6 }, () => loaf("large", "mini"));
  assert.equal(catalogueSummary(six), "Six flavours, two sizes");
});

test("catalogueSummary follows loaves being added or hidden", () => {
  const seven = Array.from({ length: 7 }, () => loaf("large", "mini"));
  assert.equal(catalogueSummary(seven), "Seven flavours, two sizes");
  assert.equal(catalogueSummary([loaf("large", "mini")]), "One flavour, two sizes");
});

test("sizesLabel names the sizes a loaf is actually on sale in", () => {
  assert.equal(sizesLabel(["large", "mini"]), "Large & mini");
  assert.equal(sizesLabel(["mini", "large"]), "Large & mini");
  assert.equal(sizesLabel(["large"]), "Large loaf");
  assert.equal(sizesLabel(["mini"]), "Mini loaf");
});

test("catalogueSummary drops the sizes once only one size is on sale anywhere", () => {
  assert.equal(catalogueSummary([loaf("large"), loaf("large"), loaf("large")]), "Three flavours");
  // Each size is still on sale somewhere, so there are still two to choose from.
  assert.equal(catalogueSummary([loaf("large"), loaf("mini")]), "Two flavours, two sizes");
});

/** A complete, valid submission of the product form, as FormData values. */
const valid = {
  nameEn: "Rosemary Sourdough",
  nameAr: "ساوردو إكليل الجبل",
  descriptionEn: "Fresh rosemary folded through.",
  descriptionAr: "",
  ingredientsEn: "Wheat flour, water, rosemary, salt.",
  ingredientsAr: "",
  largePrice: "220",
  miniPrice: "150",
  largeOnSale: "on",
  miniOnSale: "on",
  isActive: "on",
};

function errorsFor(input: Record<string, string>) {
  const parsed = productInput.safeParse(input);
  assert.equal(parsed.success, false, "expected the input to be rejected");
  return parsed.success ? {} : Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
}

test("a complete product form parses into typed values", () => {
  const parsed = productInput.parse(valid);
  assert.equal(parsed.nameEn, "Rosemary Sourdough");
  assert.equal(parsed.largePrice, 220);
  assert.equal(parsed.miniPrice, 150);
  assert.equal(parsed.largeOnSale, true);
  assert.equal(parsed.isActive, true);
});

test("unticked checkboxes arrive as missing fields and mean false", () => {
  const { largeOnSale: _l, isActive: _a, ...rest } = valid;
  const parsed = productInput.parse({ ...rest, largeOnSale: "", isActive: "" });
  assert.equal(parsed.largeOnSale, false);
  assert.equal(parsed.isActive, false);
});

test("prices accept the ways people actually type them", () => {
  assert.equal(productInput.parse({ ...valid, largePrice: "1,200" }).largePrice, 1200);
  assert.equal(productInput.parse({ ...valid, largePrice: " 180 " }).largePrice, 180);
  // Arabic-Indic digits, from an Arabic keyboard.
  assert.equal(productInput.parse({ ...valid, largePrice: "١٨٠" }).largePrice, 180);
});

test("prices must be whole, positive and sane", () => {
  assert.ok(errorsFor({ ...valid, largePrice: "180.5" }).largePrice);
  assert.ok(errorsFor({ ...valid, largePrice: "0" }).largePrice);
  assert.ok(errorsFor({ ...valid, largePrice: "-5" }).largePrice);
  assert.ok(errorsFor({ ...valid, largePrice: "abc" }).largePrice);
  assert.ok(errorsFor({ ...valid, largePrice: "1000000" }).largePrice);
});

test("a size on sale needs a price, a size off sale does not", () => {
  assert.ok(errorsFor({ ...valid, miniPrice: "" }).miniPrice);
  const parsed = productInput.parse({ ...valid, miniPrice: "", miniOnSale: "" });
  assert.equal(parsed.miniPrice, null);
  assert.equal(parsed.miniOnSale, false);
});

test("a loaf shown on the site must have at least one size on sale", () => {
  const errors = errorsFor({ ...valid, largeOnSale: "", miniOnSale: "" });
  assert.ok(errors.isActive);
  // Hidden, it's fine to have nothing on sale.
  assert.doesNotThrow(() => productInput.parse({ ...valid, largeOnSale: "", miniOnSale: "", isActive: "" }));
});

test("names are required in both languages and copy has length limits", () => {
  assert.ok(errorsFor({ ...valid, nameEn: " " }).nameEn);
  assert.ok(errorsFor({ ...valid, nameAr: "" }).nameAr);
  assert.ok(errorsFor({ ...valid, descriptionEn: "x".repeat(1001) }).descriptionEn);
  assert.ok(errorsFor({ ...valid, ingredientsAr: "x".repeat(501) }).ingredientsAr);
});

test("photo descriptions are trimmed and capped", () => {
  assert.equal(photoAltInput.parse("  A loaf on linen  "), "A loaf on linen");
  assert.equal(photoAltInput.safeParse("x".repeat(201)).success, false);
});

test("movePhoto makes a photo the main one by moving it to the front", () => {
  assert.deepEqual(movePhoto(["a", "b", "c"], "c", "make-main"), ["c", "a", "b"]);
});

test("movePhoto swaps a photo with its neighbour", () => {
  assert.deepEqual(movePhoto(["a", "b", "c"], "b", "move-earlier"), ["b", "a", "c"]);
  assert.deepEqual(movePhoto(["a", "b", "c"], "b", "move-later"), ["a", "c", "b"]);
});

test("movePhoto returns null when there's nothing to move", () => {
  assert.equal(movePhoto(["a", "b", "c"], "a", "make-main"), null);
  assert.equal(movePhoto(["a", "b", "c"], "a", "move-earlier"), null);
  assert.equal(movePhoto(["a", "b", "c"], "c", "move-later"), null);
  // Deleted in another tab meanwhile.
  assert.equal(movePhoto(["a", "b", "c"], "gone", "make-main"), null);
});

test("movePhoto leaves the original order untouched", () => {
  const ids = Object.freeze(["a", "b", "c"]);
  assert.deepEqual(movePhoto(ids, "c", "move-earlier"), ["a", "c", "b"]);
  assert.deepEqual(ids, ["a", "b", "c"]);
});

test("catalogueSummary is null when nothing is on sale, rather than 'Zero flavours'", () => {
  assert.equal(catalogueSummary([]), null);
});

test("the English name needs English letters, since the web address is made from it", () => {
  // An Arabic name typed into the English box would otherwise become /bread/loaf for good.
  assert.ok(errorsFor({ ...valid, nameEn: "ساوردو إكليل الجبل" }).nameEn);
  assert.ok(errorsFor({ ...valid, nameEn: "123 456" }).nameEn);
  assert.equal(productInput.parse({ ...valid, nameEn: "Za'atar & Olive Oil" }).nameEn, "Za'atar & Olive Oil");
  assert.equal(productInput.parse({ ...valid, nameEn: "Crème Brûlée" }).nameEn, "Crème Brûlée");
});

test("loafDeletionWarning names what goes with the loaf and says it can't be undone", () => {
  const warning = loafDeletionWarning("Classic Sourdough", 4);
  assert.match(warning, /Classic Sourdough/);
  assert.match(warning, /its 4 photos/);
  assert.match(warning, /can't be undone/);
});

test("loafDeletionWarning counts one photo, and leaves photos out when there are none", () => {
  assert.match(loafDeletionWarning("Rye", 1), /its photo\b/);
  assert.doesNotMatch(loafDeletionWarning("Rye", 1), /1 photo/);
  assert.doesNotMatch(loafDeletionWarning("Rye", 0), /photo/);
  assert.match(loafDeletionWarning("Rye", 0), /can't be undone/);
});

test("loafDeleteBlocker lets a loaf nobody has ordered be deleted", () => {
  assert.equal(loafDeleteBlocker(0), null);
});

test("loafDeleteBlocker keeps a loaf that's in orders, and says how to take it off the site", () => {
  const one = loafDeleteBlocker(1);
  assert.ok(one);
  assert.match(one, /an order\b/);
  assert.match(one, /can't be deleted/);
  assert.match(one, /Show this loaf on the website/);
  assert.match(loafDeleteBlocker(3) ?? "", /3 orders/);
});
