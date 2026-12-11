import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdmin } from "@/lib/auth";
import { MAX_UPLOAD_BYTES } from "@/lib/catalogue";
import { describeError } from "@/lib/errors";
import { BUSY, addProductPhoto, type AddPhotoOutcome, type AddPhotoProblem } from "@/lib/product-photos";
import { isSameOrigin } from "@/lib/same-origin";

export const dynamic = "force-dynamic";

/**
 * POST /api/product-photos/:productId — a photo added on the loaf's admin
 * page. Admin only: the session is checked first thing below.
 *
 * Built so that nobody can make the server read megabytes before they've
 * been checked:
 *
 *  - Not a Server Action: an action's whole request is read before its code
 *    runs, and raising the size limit for that to fit a photo would raise it
 *    for every page on the site.
 *  - Not under /api/admin: Next.js reads the whole request before any route
 *    the middleware covers, so the session check would come too late.
 *
 * So the origin and the session are checked here before the body is touched,
 * and the body is read with a hard limit.
 */

/** The photo plus the multipart wrapping around it. */
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;
const TOO_BIG = `That photo is over ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB. Please choose a smaller one.`;
const BROKEN = "The photo didn't arrive in one piece. Please try again.";
const NO_STORE = { "Cache-Control": "no-store" };

const STATUS: Record<AddPhotoProblem, number> = {
  "no-such-loaf": 404,
  unreadable: 422,
  full: 409,
  busy: 503,
};

const productIdInput = z.string().min(1).max(64);

/**
 * Uploads being read or processed right now. Each holds a few copies of up
 * to 8 MB while its form is parsed, so only a few are let in at once; the
 * admin's page sends one at a time anyway.
 */
let uploadsInFlight = 0;
const MAX_UPLOADS_IN_FLIGHT = 3;

type Upload = { ok: true; file: File } | { ok: false; error: string; status: number };

function refuse(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request.headers)) return refuse("That upload didn't come from the admin page.", 403);
  if (!(await getAdmin())) return refuse("You've been signed out. Please sign in again, then add the photo.", 401);

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data;/i.test(contentType)) return refuse("Please choose a photo.", 415);
  // A size the request declares is refused before anything is read. Without
  // one (a proxy may pass the upload on in chunks), reading stops at the same
  // limit instead.
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) return refuse(TOO_BIG, 413);

  const productId = productIdInput.safeParse((await params).id);
  if (!productId.success) return refuse("This loaf no longer exists. Go back to the product list.", 404);

  if (uploadsInFlight >= MAX_UPLOADS_IN_FLIGHT) return refuse(BUSY, 503);
  uploadsInFlight += 1;
  try {
    return await receive(request, contentType, productId.data);
  } finally {
    uploadsInFlight -= 1;
  }
}

/** Reads the photo, then checks and stores it. */
async function receive(request: Request, contentType: string, productId: string) {
  const upload = await readUpload(request, contentType);
  if (!upload.ok) return refuse(upload.error, upload.status);

  let outcome: AddPhotoOutcome;
  try {
    outcome = await addProductPhoto(productId, upload.file);
  } catch (error) {
    console.error("Admin: couldn't add a photo,", describeError(error));
    return refuse("Couldn't save the photo just now. Please try again in a moment.", 500);
  }
  if (!outcome.ok) return refuse(outcome.error, STATUS[outcome.problem]);

  // Every public page shows catalogue photos.
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

/** The uploaded file, or what's wrong with the request. */
async function readUpload(request: Request, contentType: string): Promise<Upload> {
  let form: FormData;
  try {
    const body = await readAtMost(request, MAX_REQUEST_BYTES);
    if (body === null) return { ok: false, error: TOO_BIG, status: 413 };
    form = await new Response(body, { headers: { "content-type": contentType } }).formData();
  } catch {
    return { ok: false, error: BROKEN, status: 400 };
  }

  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Please choose a photo.", status: 400 };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: TOO_BIG, status: 413 };
  return { ok: true, file };
}

/** The request's body, or null as soon as it runs past `limit` bytes. */
async function readAtMost(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      // Stop reading. If the stream has already broken, that's fine too.
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}
