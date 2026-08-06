import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { contactInput, fieldErrors } from "@/lib/validation";
import { rateLimit, clientIp, LIMITS } from "@/lib/rate-limit";
import { getNotifier } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const limited = rateLimit(`contact:${ip}`, LIMITS.contact.limit, LIMITS.contact.windowMs);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many messages. Please try again shortly." },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  const parsed = contactInput.safeParse(body);
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "website")) {
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json(
      { error: "Please check the form", fields: fieldErrors(parsed.error) },
      { status: 422 },
    );
  }

  const input = parsed.data;

  // Same message twice inside two minutes is a double-tap, not two messages.
  const recent = await db.contactMessage.findFirst({
    where: {
      contact: input.contact,
      message: input.message,
      createdAt: { gte: new Date(Date.now() - 2 * 60 * 1000) },
    },
    select: { id: true },
  });
  if (recent) return NextResponse.json({ ok: true, duplicate: true });

  await db.contactMessage.create({
    data: { name: input.name, contact: input.contact, message: input.message },
  });

  void getNotifier().send({
    subject: `Message from ${input.name}`,
    body: `Reach them on: ${input.contact}\n\n${input.message}`,
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
