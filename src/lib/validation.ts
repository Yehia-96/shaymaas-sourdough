import { z } from "zod";
import { normaliseEgyptianMobile } from "./phone";

/**
 * Request schemas for the public endpoints.
 *
 * Deliberately absent: any total. The client sends quantities and variant ids
 * only — money is computed server-side from the database. See
 * `src/lib/pricing.ts`.
 *
 * `website` on every form is a honeypot: a real browser leaves it empty
 * because it's hidden; bots fill every field they find.
 */

const honeypot = z.string().max(0, "rejected").optional();

const name = z
  .string()
  .trim()
  .min(2, "Please enter your name")
  .max(80, "That name is too long");

const phone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const e164 = normaliseEgyptianMobile(v);
    if (!e164) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please enter a valid Egyptian mobile number, e.g. 010 1234 5678",
      });
      return z.NEVER;
    }
    return e164;
  });

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a date")
  // Rejects 2026-02-30 and friends, which the regex alone would let through.
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "That date doesn't exist");

const locale = z.enum(["en", "ar"]).default("en");

export const orderInput = z.object({
  // Client-generated idempotency key, one per checkout attempt. Optional so
  // the endpoint stays usable without one.
  submissionId: z.string().uuid().optional(),
  customerName: name,
  customerPhone: phone,
  wantedDate: isoDate,
  slicing: z.enum(["whole", "sliced"]).default("whole"),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  locale,
  items: z
    .array(
      z.object({
        productVariantId: z.string().min(1),
        quantity: z.number().int().min(1, "At least one").max(20, "Maximum 20 per loaf"),
      }),
    )
    .min(1, "Add at least one loaf")
    // Two lines for the same variant would double-count against the per-line
    // cap, so require the client to merge them.
    .refine(
      (items) => new Set(items.map((i) => i.productVariantId)).size === items.length,
      "Each loaf and size should appear once",
    ),
  website: honeypot,
});

export const customRequestInput = z.object({
  name,
  phone,
  occasion: z.enum(["gathering", "gift", "cafe", "other"]),
  dateNeeded: isoDate,
  message: z.string().trim().min(10, "Tell us a little more").max(2000),
  locale,
  website: honeypot,
});

export const contactInput = z.object({
  name,
  // Free text on purpose: the design's field is "Phone or email".
  contact: z.string().trim().min(3, "How should we reach you?").max(120),
  message: z.string().trim().min(5, "Please write a message").max(2000),
  website: honeypot,
});

export type OrderInput = z.infer<typeof orderInput>;
export type CustomRequestInput = z.infer<typeof customRequestInput>;
export type ContactInput = z.infer<typeof contactInput>;

/** Flatten Zod issues into `{ field: message }` for the form components. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}
