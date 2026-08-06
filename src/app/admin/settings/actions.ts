"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { normaliseEgyptianMobile } from "@/lib/phone";
import { fieldErrors } from "@/lib/validation";

/**
 * Editing the settings that were previously only reachable through a database
 * client. Everything the design shows as an orange [TBC] marker lives here, so
 * this is how those questions get answered without a deploy.
 */

export type SettingsFormState = {
  status: "idle" | "saved" | "error";
  errors: Record<string, string>;
  message?: string;
};

/** Empty string means "not answered yet" and renders as [TBC]. */
const text = z.string().trim().max(200);
const longText = z.string().trim().max(500);

const settingsInput = z.object({
  leadTimeHours: z.coerce
    .number()
    .int()
    .min(12, "At least 12 hours")
    .max(168, "At most a week (168 hours)"),
  // Blank clears the minimum rather than setting it to zero.
  minOrderEgp: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0), "Enter a whole number, or leave blank"),

  walletNumber: text,
  instapayHandle: text,
  paymentNoteEn: longText,
  paymentNoteAr: longText,

  bakeDaysEn: text,
  bakeDaysAr: text,
  orderCutOffEn: text,
  orderCutOffAr: text,

  // Optional, but if given it becomes a wa.me link shown to customers, so it
  // has to be a real Egyptian mobile. Normalised here rather than in a second
  // pass, so this error surfaces alongside the others instead of after them.
  whatsappNumber: z
    .string()
    .trim()
    .max(30)
    .transform((value, ctx) => {
      if (!value) return "";
      const normalised = normaliseEgyptianMobile(value);
      if (!normalised) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid Egyptian mobile, e.g. 010 1234 5678",
        });
        return z.NEVER;
      }
      return normalised;
    }),
  instagramHandle: text,
  facebookHandle: text,
  cityAreaEn: text,
  cityAreaAr: text,

  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex colour, e.g. #b4643c"),
});

export async function updateSettings(
  _previous: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  await requireAdmin();

  const raw = Object.fromEntries(
    [...settingsInput.keyof().options].map((key) => [key, formData.get(key) ?? ""]),
  );

  const parsed = settingsInput.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), message: "Please check the fields marked below." };
  }

  const data = parsed.data;

  await db.siteSettings.update({
    where: { id: "singleton" },
    data: {
      ...data,
      // Stored without the @ so the UI can add it consistently.
      instagramHandle: data.instagramHandle.replace(/^@/, ""),
      facebookHandle: data.facebookHandle.replace(/^@/, ""),
    },
  });

  // These values appear on the public pages and in the WhatsApp message.
  revalidatePath("/", "layout");

  return { status: "saved", errors: {}, message: "Saved." };
}
