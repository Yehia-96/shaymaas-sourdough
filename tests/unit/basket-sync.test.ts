import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileBasket, type BasketLine, type CatalogueVariant } from "../../src/lib/basket-sync";

const classicLarge: CatalogueVariant = {
  variantId: "v-classic-large",
  productSlug: "classic",
  nameEn: "Classic Sourdough",
  nameAr: "ساوردو سادة",
  size: "large",
  priceEgp: 200,
  imageUrl: "/media/new-photo",
};

const oliveMini: CatalogueVariant = {
  variantId: "v-olive-mini",
  productSlug: "olive",
  nameEn: "Olive Sourdough",
  nameAr: "ساوردو زيتون",
  size: "mini",
  priceEgp: 160,
  imageUrl: "/images/olive.jpg",
};

const line = (variant: CatalogueVariant, quantity: number, overrides: Partial<BasketLine> = {}): BasketLine => ({
  ...variant,
  quantity,
  ...overrides,
});

test("refreshes the price, names and photo stored in the browser", () => {
  const stored = [line(classicLarge, 2, { priceEgp: 180, nameEn: "Classic", imageUrl: "/images/classic.jpg" })];

  const result = reconcileBasket(stored, [classicLarge, oliveMini]);

  assert.deepEqual(result.lines, [line(classicLarge, 2)]);
  assert.deepEqual(result.dropped, []);
  assert.equal(result.changed, true);
});

test("drops loaves that are no longer on sale and reports them", () => {
  const gone = line({ ...oliveMini, variantId: "v-hidden" }, 1);
  const stored = [line(classicLarge, 1), gone, line(oliveMini, 3)];

  const result = reconcileBasket(stored, [classicLarge, oliveMini]);

  assert.deepEqual(result.lines, [line(classicLarge, 1), line(oliveMini, 3)]);
  assert.deepEqual(result.dropped, [gone]);
  assert.equal(result.changed, true);
});

test("leaves an up-to-date basket alone", () => {
  const stored = [line(classicLarge, 1), line(oliveMini, 2)];

  const result = reconcileBasket(stored, [oliveMini, classicLarge]);

  assert.deepEqual(result.lines, stored);
  assert.equal(result.changed, false);
});

test("an empty basket stays empty", () => {
  assert.deepEqual(reconcileBasket([], [classicLarge]), { lines: [], dropped: [], changed: false });
});

test("does not modify the stored lines it was given", () => {
  const stored = [line(classicLarge, 1, { priceEgp: 1 })];
  const snapshot = structuredClone(stored);

  reconcileBasket(stored, [classicLarge]);

  assert.deepEqual(stored, snapshot);
});

test("when every loaf is hidden, the whole basket is taken out and reported", () => {
  // The catalogue comes from the page itself: a failed load is an error page,
  // never an empty list, so empty really does mean nothing is on sale.
  const stored = [line(classicLarge, 2), line(oliveMini, 1)];

  const result = reconcileBasket(stored, []);

  assert.deepEqual(result.lines, []);
  assert.deepEqual(result.dropped, stored);
  assert.equal(result.changed, true);
});
