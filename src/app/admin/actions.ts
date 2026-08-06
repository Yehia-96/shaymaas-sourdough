"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin, destroySession } from "@/lib/auth";

/**
 * Dashboard mutations.
 *
 * Every one starts with requireAdmin(). Server Actions are POST endpoints that
 * happen to look like functions — being inside an authenticated page does not
 * authenticate the action, so the check is repeated here rather than assumed.
 */

/** new → confirmed → baked → collected, plus cancelled from anywhere. */
const ORDER_TRANSITIONS: Record<string, string[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["baked", "cancelled"],
  baked: ["collected", "cancelled"],
  collected: [],
  cancelled: [],
};

const setOrderStatusInput = z.object({
  orderId: z.string().min(1),
  status: z.enum(["confirmed", "baked", "collected", "cancelled"]),
});

export async function setOrderStatus(formData: FormData) {
  await requireAdmin();

  const parsed = setOrderStatusInput.safeParse({
    orderId: formData.get("orderId"),
    status: formData.get("status"),
  });
  if (!parsed.success) return;

  const { orderId, status } = parsed.data;

  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { status: true },
  });
  if (!order) return;

  // Reject nonsensical jumps (collected → new, say) rather than trusting the
  // button that was rendered.
  if (!ORDER_TRANSITIONS[order.status]?.includes(status)) return;

  await db.order.update({ where: { id: orderId }, data: { status } });
  revalidatePath("/admin");
}

const setCustomStatusInput = z.object({
  requestId: z.string().min(1),
  status: z.enum(["quoted", "accepted", "declined"]),
  // Empty string clears the quote.
  quoteEgp: z.string().optional(),
});

export async function setCustomRequestStatus(formData: FormData) {
  await requireAdmin();

  const parsed = setCustomStatusInput.safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
    quoteEgp: formData.get("quoteEgp") ?? undefined,
  });
  if (!parsed.success) return;

  const { requestId, status, quoteEgp } = parsed.data;

  const quote =
    quoteEgp && quoteEgp.trim() !== "" ? Math.max(0, Math.trunc(Number(quoteEgp))) : null;
  if (quoteEgp && quoteEgp.trim() !== "" && !Number.isFinite(quote)) return;

  await db.customRequest.update({
    where: { id: requestId },
    data: { status, ...(quote !== null ? { quoteEgp: quote } : {}) },
  });
  revalidatePath("/admin");
}

export async function signOut() {
  await destroySession();
  redirect("/admin/login");
}
