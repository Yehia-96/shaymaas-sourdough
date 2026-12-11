import "server-only";

import { randomBytes } from "node:crypto";
import { db } from "./db";
import { MAX_PHOTOS_PER_PRODUCT } from "./catalogue";
import { ImageRejectedError, processProductPhoto, type ProcessedPhoto } from "./images";
import { QueueFullError } from "./one-at-a-time";
import { lockProduct, normalisePhotoOrder } from "./admin-catalogue";

/**
 * Adding a photo to a loaf: checked and re-encoded (see images.ts), then
 * stored as the loaf's last photo. Called by the admin's upload route once it
 * has checked the session.
 */

export type AddPhotoProblem = "no-such-loaf" | "unreadable" | "full" | "busy";

export type AddPhotoOutcome = { ok: true } | { ok: false; problem: AddPhotoProblem; error: string };

/** For when too many photos are being processed at once. */
export const BUSY = "Other photos are still being processed. Please try again in a moment.";

class NoRoomError extends Error {}

const failure = (problem: AddPhotoProblem, error: string): AddPhotoOutcome => ({ ok: false, problem, error });

export async function addProductPhoto(productId: string, file: Blob): Promise<AddPhotoOutcome> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { nameEn: true },
  });
  if (!product) return failure("no-such-loaf", "This loaf no longer exists. Go back to the product list.");

  let photo: ProcessedPhoto;
  try {
    photo = await processProductPhoto(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof ImageRejectedError) return failure("unreadable", error.message);
    if (error instanceof QueueFullError) return failure("busy", BUSY);
    throw error;
  }

  try {
    await storePhoto(productId, product.nameEn, photo);
  } catch (error) {
    if (error instanceof NoRoomError) {
      return failure("full", `A loaf can have up to ${MAX_PHOTOS_PER_PRODUCT} photos. Delete one to add another.`);
    }
    throw error;
  }
  return { ok: true };
}

async function storePhoto(productId: string, alt: string, photo: ProcessedPhoto): Promise<void> {
  // Random and never reused, which is what lets /media cache it for a year.
  const uploadId = randomBytes(16).toString("base64url");

  await db.$transaction(async (tx) => {
    // Locked, then counted, so two uploads at once can't both squeeze past
    // the limit.
    await lockProduct(tx, productId);
    const count = await tx.productImage.count({ where: { productId } });
    if (count >= MAX_PHOTOS_PER_PRODUCT) throw new NoRoomError();

    await tx.productImage.create({
      data: {
        product: { connect: { id: productId } },
        url: `/media/${uploadId}`,
        // Describes the photo for screen readers; editable afterwards.
        alt,
        sortOrder: count,
        upload: {
          create: {
            id: uploadId,
            mimeType: photo.mimeType,
            width: photo.width,
            height: photo.height,
            byteSize: photo.byteSize,
            // Prisma's Bytes wants a plain ArrayBuffer-backed array; sharp
            // hands back a pooled Buffer. A copy of one photo.
            data: new Uint8Array(photo.data),
          },
        },
      },
    });
    await normalisePhotoOrder(tx, productId);
  });
}
