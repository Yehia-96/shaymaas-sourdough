/**
 * The bakery runs on Cairo calendar days, but the server almost certainly runs
 * in UTC. Every "what day is it" decision goes through here so a request at
 * 23:30 Cairo doesn't get judged against yesterday's UTC date.
 *
 * No dependency: Intl knows the zone (including DST, which Egypt reintroduced
 * in 2023), so we format to an ISO date in Cairo and compare strings. Calendar
 * dates in YYYY-MM-DD sort lexicographically, which is exactly the comparison
 * we want.
 */
export const BAKERY_TZ = "Africa/Cairo";

const isoInCairo = new Intl.DateTimeFormat("en-CA", {
  timeZone: BAKERY_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Calendar date in Cairo for an instant, as "YYYY-MM-DD". */
export function cairoDateString(instant: Date = new Date()): string {
  return isoInCairo.format(instant);
}

/**
 * Store a date-only value. Prisma's `@db.Date` drops the time, but we pin to
 * UTC midnight so the value that goes in is unambiguous.
 */
export function dateOnly(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Read a `@db.Date` column back as "YYYY-MM-DD" without a timezone shift. */
export function toIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * Earliest calendar date a customer may ask for: the Cairo date on which the
 * lead time expires. With the default 48h, an order placed any time Monday can
 * ask for Wednesday at the earliest.
 */
export function earliestWantedDate(leadTimeHours: number, now: Date = new Date()): string {
  return cairoDateString(new Date(now.getTime() + leadTimeHours * 3_600_000));
}

/** Latest date we'll take a request for — keeps the bake calendar sane. */
export const MAX_DAYS_AHEAD = 90;

export function latestWantedDate(now: Date = new Date()): string {
  return cairoDateString(new Date(now.getTime() + MAX_DAYS_AHEAD * 86_400_000));
}

export type WantedDateProblem = "too-soon" | "too-far";

export function checkWantedDate(
  iso: string,
  leadTimeHours: number,
  now: Date = new Date(),
): WantedDateProblem | null {
  if (iso < earliestWantedDate(leadTimeHours, now)) return "too-soon";
  if (iso > latestWantedDate(now)) return "too-far";
  return null;
}
