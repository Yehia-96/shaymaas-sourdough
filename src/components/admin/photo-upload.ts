import { MAX_UPLOAD_BYTES, PHOTO_MAX_EDGE } from "@/lib/catalogue";

/**
 * Browser-side half of adding a photo. The server checks and re-encodes
 * every upload regardless (src/lib/images.ts); this only makes it smaller
 * and quicker to send.
 */

const SHRINKABLE = new Set(["image/jpeg", "image/png", "image/webp"]);
export const UPLOAD_LIMIT_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

export const SIGNED_OUT = "You've been signed out. Please sign in again, then add the photo.";
const NOT_SENT =
  "The upload didn't go through. Check your connection and try again. If it keeps failing, reload the page: you may have been signed out.";

/**
 * Scales a photo down before it's sent: a 5 MB phone photo becomes a few
 * hundred KB, which matters on mobile data. If anything goes wrong here the
 * original file is sent instead.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!SHRINKABLE.has(file.type) || typeof createImageBitmap !== "function") return file;
  try {
    // Applies the camera's orientation flag, so portrait photos stay upright.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    // JPEG has no transparency: paint white first so it doesn't come out black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/**
 * Sends one photo to the upload route. Resolves to null once it's stored, or
 * to a message saying what went wrong.
 */
export async function sendPhoto(productId: string, photo: Blob, fileName: string): Promise<string | null> {
  const body = new FormData();
  body.set("photo", photo, fileName);

  let response: Response;
  try {
    response = await fetch(`/api/product-photos/${encodeURIComponent(productId)}`, {
      method: "POST",
      body,
    });
  } catch {
    return NOT_SENT;
  }
  if (response.ok) return null;
  if (response.status === 401) return SIGNED_OUT;

  const reply: unknown = await response.json().catch(() => null);
  if (reply && typeof reply === "object" && "error" in reply && typeof reply.error === "string") {
    return reply.error;
  }
  return response.status === 413 ? `It's over ${UPLOAD_LIMIT_MB} MB. Please choose a smaller photo.` : NOT_SENT;
}
