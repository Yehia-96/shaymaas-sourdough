import { db } from "@/lib/db";

/**
 * Photos uploaded from the admin, read from Postgres (see `ImageUpload`).
 *
 * Each id is random and never reused — replacing a photo creates a new one —
 * so responses are immutable and cached for a year. In practice next/image
 * fetches each photo from here once per size and serves its own optimised
 * copies afterwards, so the database is rarely read.
 *
 * Public on purpose: these are the product photos on the public pages.
 */

const ID = /^[A-Za-z0-9_-]{16,64}$/;

function notFound() {
  return new Response("Not found", { status: 404 });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID.test(id)) return notFound();

  const upload = await db.imageUpload.findUnique({
    where: { id },
    select: { data: true, mimeType: true },
  });
  if (!upload) return notFound();

  return new Response(Buffer.from(upload.data), {
    headers: {
      // Always image/jpeg in practice: uploads are re-encoded before storage.
      "content-type": upload.mimeType,
      "content-length": String(upload.data.byteLength),
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
