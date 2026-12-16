import { NextResponse, type NextRequest } from "next/server";
import { isSignedIn } from "@/lib/auth";
import { describeError } from "@/lib/errors";
import { pulse } from "@/lib/pulse";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * "Anything new?", asked by the open dashboard every few seconds.
 *
 * ?epoch=…&since=… is where the dashboard got to last time; the answer lists
 * the orders and custom requests that came in after that. It's answered from
 * the server's memory (src/lib/pulse.ts), so asking often doesn't keep the
 * database awake.
 */
export async function GET(request: NextRequest) {
  let signedIn: boolean;
  try {
    signedIn = await isSignedIn();
  } catch (error) {
    console.error("Pulse: couldn't check the session,", describeError(error));
    return NextResponse.json({ error: "Try again in a moment" }, { status: 503, headers: NO_STORE });
  }
  if (!signedIn) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: NO_STORE });

  const params = request.nextUrl.searchParams;
  const epoch = params.get("epoch");
  const since = Number(params.get("since"));
  const reading = pulse().since(
    epoch && epoch.length <= 64 ? epoch : null,
    Number.isSafeInteger(since) && since >= 0 ? since : 0,
  );
  return NextResponse.json(reading, { headers: NO_STORE });
}
