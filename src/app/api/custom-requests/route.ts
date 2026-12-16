import { NextResponse, after } from "next/server";
import { db } from "@/lib/db";
import { customRequestInput, fieldErrors } from "@/lib/validation";
import { checkWantedDate, dateOnly, earliestWantedDate } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { rateLimit, clientIp, LIMITS } from "@/lib/rate-limit";
import { announce } from "@/lib/announce";
import { customRequestAlert } from "@/lib/alerts";
import { formatEgyptianMobile } from "@/lib/phone";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = clientIp(request.headers);
  const limited = rateLimit(
    `custom:${ip}`,
    LIMITS.customRequests.limit,
    LIMITS.customRequests.windowMs,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }

  const parsed = customRequestInput.safeParse(body);
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "website")) {
      return NextResponse.json({ reference: "#0000", status: "new" });
    }
    return NextResponse.json(
      { error: "Please check the form", fields: fieldErrors(parsed.error) },
      { status: 422 },
    );
  }

  const input = parsed.data;
  const settings = await getSettings();

  // Custom work needs at least as much notice as a standard bake.
  const dateProblem = checkWantedDate(input.dateNeeded, settings.leadTimeHours);
  if (dateProblem) {
    const message =
      dateProblem === "too-soon"
        ? `We need at least ${settings.leadTimeHours} hours — the earliest date is ${earliestWantedDate(settings.leadTimeHours)}.`
        : "Please choose a date within the next 90 days.";
    return NextResponse.json({ error: message, fields: { dateNeeded: message } }, { status: 422 });
  }

  const created = await db.customRequest.create({
    data: {
      name: input.name,
      phone: input.phone,
      occasion: input.occasion,
      dateNeeded: dateOnly(input.dateNeeded),
      message: input.message,
      locale: input.locale,
    },
    select: { id: true, requestNumber: true, status: true },
  });

  // After the customer has their answer, as for orders.
  after(() =>
    announce(
      { kind: "custom", id: created.id, number: created.requestNumber, name: input.name, totalEgp: null },
      customRequestAlert({
        id: created.id,
        requestNumber: created.requestNumber,
        name: input.name,
        occasion: input.occasion,
        dateNeeded: dateOnly(input.dateNeeded),
      }),
      {
        subject: `Custom request #${created.requestNumber} — ${input.name}`,
        body: [
          `Occasion:  ${input.occasion}`,
          `Needed:    ${input.dateNeeded}`,
          `WhatsApp:  ${formatEgyptianMobile(input.phone)}`,
          ``,
          input.message,
        ].join("\n"),
      },
    ),
  );

  return NextResponse.json(
    { reference: `#${created.requestNumber}`, status: created.status },
    { status: 201 },
  );
}
