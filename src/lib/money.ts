import type { OrderStatus } from "@prisma/client";
import { dateOnly, toIsoDate } from "./dates";
import { formatWantedDate } from "./format";

/**
 * The money page's sums (/admin/money): what was earned over a date range.
 *
 * Earned means paid. An order counts once it's confirmed (the customer has
 * transferred the money; see src/lib/whatsapp.ts), on its bake date, and keeps
 * counting when it's baked and collected. Accepted custom orders count at
 * their quoted price on the day they're needed. Orders still waiting for
 * payment are totalled apart, and cancelled ones don't count at all.
 */

export type RangeKey = "this-month" | "last-month" | "last-3-months" | "this-year" | "custom";
type PresetKey = Exclude<RangeKey, "custom">;

/** Dates are inclusive, as "YYYY-MM-DD" Cairo calendar dates. */
export type MoneyRange = { key: RangeKey; from: string; to: string; problem?: string };

export const RANGE_PRESETS: readonly { key: PresetKey; label: string }[] = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-3-months", label: "Last 3 months" },
  { key: "this-year", label: "This year" },
];

/** About three years: plenty for looking back, and it keeps each page's query bounded. */
const MAX_DAYS = 3 * 366;
/** Up to this many days, the breakdown is by bake day rather than by month. */
const DAILY_UP_TO_DAYS = 31;
const DAY_MS = 86_400_000;

const isPreset = (key: string | undefined): key is PresetKey => RANGE_PRESETS.some((preset) => preset.key === key);

function isRealDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = dateOnly(value);
  // Rejects dates that don't exist, such as 30 February.
  return !Number.isNaN(date.getTime()) && toIsoDate(date) === value;
}

/** Months count from 0 and may run past either end of the year. */
const monthStart = (year: number, month: number) => toIsoDate(new Date(Date.UTC(year, month, 1)));
const monthEnd = (year: number, month: number) => toIsoDate(new Date(Date.UTC(year, month + 1, 0)));
const daysIn = (from: string, to: string) => Math.round((dateOnly(to).getTime() - dateOnly(from).getTime()) / DAY_MS) + 1;

function presetRange(key: PresetKey, today: string): MoneyRange {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  switch (key) {
    case "last-month":
      return { key, from: monthStart(year, month - 1), to: monthEnd(year, month - 1) };
    case "last-3-months":
      return { key, from: monthStart(year, month - 2), to: monthEnd(year, month) };
    case "this-year":
      return { key, from: `${year}-01-01`, to: `${year}-12-31` };
    case "this-month":
      return { key, from: monthStart(year, month), to: monthEnd(year, month) };
  }
}

/** The range the page's address asks for; anything unusable falls back to this month. */
export function resolveRange(params: { range?: string; from?: string; to?: string }, today: string): MoneyRange {
  if (params.range !== "custom") return presetRange(isPreset(params.range) ? params.range : "this-month", today);

  const { from, to } = params;
  if (!isRealDate(from) || !isRealDate(to)) {
    return { ...presetRange("this-month", today), problem: "Pick both a start and an end date. Showing this month instead." };
  }
  const [start, end] = from <= to ? [from, to] : [to, from];
  if (daysIn(start, end) > MAX_DAYS) {
    return { ...presetRange("this-month", today), problem: "Pick a range of three years or less. Showing this month instead." };
  }
  return { key: "custom", from: start, to: end };
}

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/** "1 Dec – 31 Dec 2026"; the year only once when both ends share it. */
export function describeRange({ from, to }: { from: string; to: string }): string {
  if (from === to) return DAY_MONTH_YEAR.format(dateOnly(from));
  const start = from.slice(0, 4) === to.slice(0, 4) ? DAY_MONTH : DAY_MONTH_YEAR;
  return `${start.format(dateOnly(from))} – ${DAY_MONTH_YEAR.format(dateOnly(to))}`;
}

// --- the sums ----------------------------------------------------------------

const PAID: ReadonlySet<OrderStatus> = new Set<OrderStatus>(["confirmed", "baked", "collected"]);

export type MoneyOrder = {
  status: OrderStatus;
  wantedDate: Date;
  totalEgp: number;
  items: { name: string; quantity: number; lineTotalEgp: number }[];
};
export type MoneyCustom = { dateNeeded: Date; quoteEgp: number };

export type MoneyPeriod = {
  /** "2026-12-04" for a day, "2026-12" for a month. */
  key: string;
  label: string;
  /** For the chart's axis: the year only where it changes. */
  shortLabel: string;
  earnedEgp: number;
  paidOrders: number;
  customOrders: number;
};

export type MoneySummary = {
  earnedEgp: number;
  paidOrders: number;
  loaves: number;
  /** Per paid loaf order; null when there are none. */
  averageOrderEgp: number | null;
  custom: { orders: number; earnedEgp: number };
  awaiting: { orders: number; totalEgp: number };
  grouping: "day" | "month";
  periods: MoneyPeriod[];
  byLoaf: { name: string; loaves: number; earnedEgp: number }[];
  /** What paid orders cost beyond their loaves, such as a delivery fee. */
  extrasEgp: number;
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function summarizeMoney(range: MoneyRange, orders: MoneyOrder[], customs: MoneyCustom[]): MoneySummary {
  const paid = orders.filter((order) => PAID.has(order.status));
  const waiting = orders.filter((order) => order.status === "new");
  const lines = paid.flatMap((order) => order.items);
  const ordersEgp = sum(paid.map((order) => order.totalEgp));
  const customEgp = sum(customs.map((custom) => custom.quoteEgp));
  const grouping = daysIn(range.from, range.to) <= DAILY_UP_TO_DAYS ? "day" : "month";

  return {
    earnedEgp: ordersEgp + customEgp,
    paidOrders: paid.length,
    loaves: sum(lines.map((line) => line.quantity)),
    averageOrderEgp: paid.length > 0 ? Math.round(ordersEgp / paid.length) : null,
    custom: { orders: customs.length, earnedEgp: customEgp },
    awaiting: { orders: waiting.length, totalEgp: sum(waiting.map((order) => order.totalEgp)) },
    grouping,
    periods: grouping === "day" ? dailyPeriods(paid, customs) : monthlyPeriods(range, paid, customs),
    byLoaf: takingsByLoaf(lines),
    extrasEgp: ordersEgp - sum(lines.map((line) => line.lineTotalEgp)),
  };
}

function period(key: string, label: string, shortLabel: string, paid: MoneyOrder[], customs: MoneyCustom[]): MoneyPeriod {
  return {
    key,
    label,
    shortLabel,
    earnedEgp: sum(paid.map((order) => order.totalEgp)) + sum(customs.map((custom) => custom.quoteEgp)),
    paidOrders: paid.length,
    customOrders: customs.length,
  };
}

/** Only the days something was earned on: the bake days. */
function dailyPeriods(paid: MoneyOrder[], customs: MoneyCustom[]): MoneyPeriod[] {
  const dayOf = (date: Date) => toIsoDate(date);
  const days = [...new Set([...paid.map((o) => dayOf(o.wantedDate)), ...customs.map((c) => dayOf(c.dateNeeded))])].sort();
  return days.map((day) =>
    period(
      day,
      formatWantedDate(dateOnly(day)),
      DAY_MONTH.format(dateOnly(day)),
      paid.filter((order) => dayOf(order.wantedDate) === day),
      customs.filter((custom) => dayOf(custom.dateNeeded) === day),
    ),
  );
}

/** Every month in the range, including any with nothing earned. */
function monthlyPeriods(range: MoneyRange, paid: MoneyOrder[], customs: MoneyCustom[]): MoneyPeriod[] {
  const year = Number(range.from.slice(0, 4));
  const month = Number(range.from.slice(5, 7)) - 1;
  const count = (Number(range.to.slice(0, 4)) - year) * 12 + Number(range.to.slice(5, 7)) - 1 - month + 1;
  const monthOf = (date: Date) => toIsoDate(date).slice(0, 7);

  return Array.from({ length: count }, (_, i) => {
    const first = dateOnly(monthStart(year, month + i));
    const key = toIsoDate(first).slice(0, 7);
    const newYear = i > 0 && key.endsWith("-01");
    return period(
      key,
      MONTH_YEAR.format(first),
      (newYear ? MONTH_YEAR : MONTH).format(first),
      paid.filter((order) => monthOf(order.wantedDate) === key),
      customs.filter((custom) => monthOf(custom.dateNeeded) === key),
    );
  });
}

// --- the chart's axis ---------------------------------------------------------

const NICE_STEPS = [1, 2, 2.5, 5, 10];

/** Gridline values from 0 in clean steps (1, 2, 2.5 or 5 times a power of ten), ending just above `max`. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0];
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, (NICE_STEPS.find((nice) => nice >= rough / magnitude) ?? 10) * magnitude);
  const count = Math.ceil(max / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** In full below 10,000 (2,500); shortened on an axis that reaches it (5K, 12.5K). */
export function axisLabel(value: number, top: number): string {
  return top >= 10_000 && value !== 0 ? `${value / 1000}K` : value.toLocaleString("en-US");
}

function takingsByLoaf(lines: MoneyOrder["items"]): MoneySummary["byLoaf"] {
  const names = [...new Set(lines.map((line) => line.name))];
  return names
    .map((name) => {
      const own = lines.filter((line) => line.name === name);
      return { name, loaves: sum(own.map((line) => line.quantity)), earnedEgp: sum(own.map((line) => line.lineTotalEgp)) };
    })
    .sort((a, b) => b.earnedEgp - a.earnedEgp || a.name.localeCompare(b.name));
}
