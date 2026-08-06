import { cache } from "react";
import { db } from "./db";

/**
 * Baker-editable settings. Everything the prototype shows as an orange [TBC]
 * marker lives here, so the answers to the client's open questions can land
 * without a deploy.
 *
 * `cache` dedupes this within a single render pass — the header, footer and
 * page body all want the same row.
 */
export const getSettings = cache(async () => {
  const existing = await db.siteSettings.findUnique({ where: { id: "singleton" } });
  if (existing) return existing;
  // First boot before the seed has run.
  return db.siteSettings.create({ data: { id: "singleton" } });
});

export type Settings = Awaited<ReturnType<typeof getSettings>>;

/**
 * Renders a value, or the design's `[TBC]` placeholder when the client hasn't
 * answered yet. Keeping the marker visible is the point — a blank space would
 * hide the open question.
 */
export function orTbc(value: string | null | undefined, hint: string): string {
  return value && value.trim() ? value : `[${hint} TBC]`;
}

export function isTbc(value: string | null | undefined): boolean {
  return !value || !value.trim();
}
