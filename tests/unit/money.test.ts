import { test } from "node:test";
import assert from "node:assert/strict";
import { axisLabel, axisTicks, describeRange, resolveRange, summarizeMoney, type MoneyOrder } from "../../src/lib/money";

// --- the date range ---------------------------------------------------------

const TODAY = "2026-12-16";

test("the preset ranges cover whole calendar months", () => {
  const span = (range: string, today = TODAY) => {
    const { from, to } = resolveRange({ range }, today);
    return `${from}..${to}`;
  };
  assert.equal(span("this-month"), "2026-12-01..2026-12-31");
  assert.equal(span("last-month"), "2026-11-01..2026-11-30");
  assert.equal(span("last-3-months"), "2026-10-01..2026-12-31");
  assert.equal(span("this-year"), "2026-01-01..2026-12-31");
  // Across the new year.
  assert.equal(span("last-month", "2027-01-05"), "2026-12-01..2026-12-31");
  assert.equal(span("last-3-months", "2027-01-05"), "2026-11-01..2027-01-31");
  // February in a leap year.
  assert.equal(span("this-month", "2028-02-10"), "2028-02-01..2028-02-29");
});

test("no range, or one that doesn't exist, means this month", () => {
  assert.deepEqual(resolveRange({}, TODAY), { key: "this-month", from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(resolveRange({ range: "forever" }, TODAY), { key: "this-month", from: "2026-12-01", to: "2026-12-31" });
});

test("any two dates make a range, whichever way round they're given", () => {
  assert.deepEqual(resolveRange({ range: "custom", from: "2026-11-25", to: "2026-12-05" }, TODAY), {
    key: "custom",
    from: "2026-11-25",
    to: "2026-12-05",
  });
  assert.deepEqual(resolveRange({ range: "custom", from: "2026-12-05", to: "2026-11-25" }, TODAY), {
    key: "custom",
    from: "2026-11-25",
    to: "2026-12-05",
  });
});

test("dates that can't be used fall back to this month, saying why", () => {
  for (const params of [
    { range: "custom", from: "2026-02-30", to: "2026-03-10" },
    { range: "custom", from: "yesterday", to: "2026-03-10" },
    { range: "custom", from: "2026-03-01" },
    { range: "custom", from: "2020-01-01", to: "2026-12-31" },
  ]) {
    const range = resolveRange(params, TODAY);
    assert.equal(range.key, "this-month", JSON.stringify(params));
    assert.equal(range.from, "2026-12-01");
    assert.match(range.problem ?? "", /./, JSON.stringify(params));
  }
});

test("a range is described in words", () => {
  assert.equal(describeRange({ from: "2026-12-01", to: "2026-12-31" }), "1 Dec – 31 Dec 2026");
  assert.equal(describeRange({ from: "2026-11-25", to: "2027-01-05" }), "25 Nov 2026 – 5 Jan 2027");
  assert.equal(describeRange({ from: "2026-12-16", to: "2026-12-16" }), "16 Dec 2026");
});

// --- what was earned ---------------------------------------------------------

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const order = (status: MoneyOrder["status"], iso: string, items: [string, number, number][]): MoneyOrder => ({
  status,
  wantedDate: day(iso),
  totalEgp: items.reduce((sum, [, , egp]) => sum + egp, 0),
  items: items.map(([name, quantity, lineTotalEgp]) => ({ name, quantity, lineTotalEgp })),
});

const DECEMBER = { key: "this-month" as const, from: "2026-12-01", to: "2026-12-31" };

test("paid orders count, by bake date; unpaid ones are listed apart and cancelled ones not at all", () => {
  const summary = summarizeMoney(
    DECEMBER,
    [
      order("confirmed", "2026-12-04", [["Classic", 2, 400]]),
      order("baked", "2026-12-04", [["Olive", 1, 250]]),
      order("collected", "2026-12-11", [["Classic", 1, 200], ["Olive", 2, 500]]),
      order("new", "2026-12-18", [["Classic", 3, 600]]),
      order("cancelled", "2026-12-11", [["Classic", 5, 1000]]),
    ],
    [],
  );
  assert.equal(summary.earnedEgp, 1350);
  assert.equal(summary.paidOrders, 3);
  assert.equal(summary.loaves, 6);
  assert.equal(summary.averageOrderEgp, 450);
  assert.deepEqual(summary.awaiting, { orders: 1, totalEgp: 600 });
});

test("accepted custom orders add their quoted price", () => {
  const summary = summarizeMoney(DECEMBER, [order("confirmed", "2026-12-04", [["Classic", 2, 400]])], [
    { dateNeeded: day("2026-12-20"), quoteEgp: 1500 },
  ]);
  assert.equal(summary.earnedEgp, 1900);
  assert.deepEqual(summary.custom, { orders: 1, earnedEgp: 1500 });
  // The average is per loaf order; a custom cake would skew it.
  assert.equal(summary.averageOrderEgp, 400);
});

test("nothing paid yet gives zeros and no average", () => {
  const summary = summarizeMoney(DECEMBER, [order("new", "2026-12-18", [["Classic", 1, 200]])], []);
  assert.equal(summary.earnedEgp, 0);
  assert.equal(summary.averageOrderEgp, null);
  assert.deepEqual(summary.periods, []);
  assert.deepEqual(summary.byLoaf, []);
});

test("a range of a month or less is broken down by bake day", () => {
  const summary = summarizeMoney(
    DECEMBER,
    [
      order("collected", "2026-12-11", [["Classic", 1, 200]]),
      order("confirmed", "2026-12-04", [["Classic", 2, 400]]),
      order("baked", "2026-12-04", [["Olive", 1, 250]]),
    ],
    [{ dateNeeded: day("2026-12-11"), quoteEgp: 1000 }],
  );
  assert.equal(summary.grouping, "day");
  assert.deepEqual(
    summary.periods.map(({ key, label, earnedEgp, paidOrders, customOrders }) => [key, label, earnedEgp, paidOrders, customOrders]),
    [
      ["2026-12-04", "Fri 4 Dec", 650, 2, 0],
      ["2026-12-11", "Fri 11 Dec", 1200, 1, 1],
    ],
  );
});

test("a longer range is broken down by month, empty months included", () => {
  const range = { key: "custom" as const, from: "2026-09-15", to: "2026-12-31" };
  const summary = summarizeMoney(range, [
    order("confirmed", "2026-09-20", [["Classic", 1, 200]]),
    order("confirmed", "2026-12-04", [["Classic", 2, 400]]),
  ], []);
  assert.equal(summary.grouping, "month");
  assert.deepEqual(
    summary.periods.map(({ key, label, shortLabel, earnedEgp }) => [key, label, shortLabel, earnedEgp]),
    [
      ["2026-09", "Sept 2026", "Sept", 200],
      ["2026-10", "Oct 2026", "Oct", 0],
      ["2026-11", "Nov 2026", "Nov", 0],
      ["2026-12", "Dec 2026", "Dec", 400],
    ],
  );
});

test("months across a new year show the year where it changes", () => {
  const range = { key: "custom" as const, from: "2026-11-01", to: "2027-02-28" };
  const summary = summarizeMoney(range, [], []);
  assert.deepEqual(
    summary.periods.map((period) => period.shortLabel),
    ["Nov", "Dec", "Jan 2027", "Feb"],
  );
});

test("each loaf's takings are listed, biggest first", () => {
  const summary = summarizeMoney(
    DECEMBER,
    [
      order("confirmed", "2026-12-04", [["Classic", 2, 400], ["Olive", 1, 250]]),
      order("collected", "2026-12-11", [["Olive", 2, 500], ["Seeded", 1, 250]]),
    ],
    [],
  );
  assert.deepEqual(summary.byLoaf, [
    { name: "Olive", loaves: 3, earnedEgp: 750 },
    { name: "Classic", loaves: 2, earnedEgp: 400 },
    { name: "Seeded", loaves: 1, earnedEgp: 250 },
  ]);
  assert.equal(summary.extrasEgp, 0);
});

test("anything an order costs beyond its loaves (a delivery fee) is shown apart, so the loaves still add up", () => {
  const withDelivery = { ...order("confirmed", "2026-12-04", [["Classic", 2, 400]]), totalEgp: 450 };
  const summary = summarizeMoney(DECEMBER, [withDelivery], []);
  assert.equal(summary.earnedEgp, 450);
  assert.equal(summary.extrasEgp, 50);
});

// --- the chart's axis ---------------------------------------------------------

test("the axis climbs in clean steps to just above the biggest value", () => {
  assert.deepEqual(axisTicks(12480), [0, 5000, 10000, 15000]);
  assert.deepEqual(axisTicks(650), [0, 200, 400, 600, 800]);
  assert.deepEqual(axisTicks(1200), [0, 500, 1000, 1500]);
  assert.deepEqual(axisTicks(1000), [0, 250, 500, 750, 1000]);
  assert.deepEqual(axisTicks(30), [0, 10, 20, 30]);
  assert.deepEqual(axisTicks(0), [0]);
});

test("axis numbers are in full below 10,000 and shortened above", () => {
  assert.equal(axisLabel(2500, 5000), "2,500");
  assert.equal(axisLabel(0, 15000), "0");
  assert.equal(axisLabel(5000, 15000), "5K");
  assert.equal(axisLabel(12500, 25000), "12.5K");
});
