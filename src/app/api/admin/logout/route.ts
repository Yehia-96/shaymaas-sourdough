import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * POST, never GET: a logout on GET can be triggered by any image tag pointing
 * at it.
 */
export async function POST() {
  await destroySession();
  return NextResponse.json({ ok: true });
}
