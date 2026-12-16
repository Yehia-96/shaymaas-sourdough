"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import { MESSAGE_KEYS, overridesOf, templateProblem, type MessageTemplates } from "@/lib/message-templates";

export type MessagesFormState = {
  status: "idle" | "saved" | "error";
  errors: Record<string, string>;
  message?: string;
};

/**
 * Saves the wording of the WhatsApp messages. Each box is checked for blanks
 * that don't exist (a typo would otherwise reach customers as "{nmae}"), and
 * only wording that differs from the default is stored.
 */
export async function updateMessages(_previous: MessagesFormState, formData: FormData): Promise<MessagesFormState> {
  await requireAdmin();

  const typed = MESSAGE_KEYS.map((key) => {
    const raw = formData.get(key);
    const text = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
    // An emptied box goes back to the default wording, so it's never a problem.
    return { key, text, problem: text ? templateProblem(key, text) : null };
  });

  const errors = Object.fromEntries(typed.flatMap(({ key, problem }) => (problem ? [[key, problem]] : [])));
  if (Object.keys(errors).length > 0) {
    return { status: "error", errors, message: "Please check the messages marked above." };
  }

  const templates = Object.fromEntries(typed.map(({ key, text }) => [key, text])) as Partial<MessageTemplates>;
  try {
    await db.siteSettings.update({
      where: { id: "singleton" },
      data: { messageTemplates: overridesOf(templates) },
    });
  } catch (error) {
    // Reported in the form, so what was typed stays on screen to try again.
    console.error("Admin: couldn't save the messages,", describeError(error));
    return { status: "error", errors: {}, message: "Couldn't save just now. Please try again in a moment." };
  }

  // The greeting is on every public page; the order messages are on the
  // order pages.
  revalidatePath("/", "layout");
  return { status: "saved", errors: {}, message: "Saved." };
}
