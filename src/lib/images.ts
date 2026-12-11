import "server-only";

import sharp from "sharp";
import { MAX_UPLOAD_BYTES, PHOTO_MAX_EDGE } from "./catalogue";
import { describeError } from "./errors";
import { oneAtATime } from "./one-at-a-time";

export { MAX_UPLOAD_BYTES, PHOTO_MAX_EDGE };

// One thread for photo work. sharp's setting covers the whole process, and
// next.config.ts asks the same of Next's image optimiser: on a server with a
// tenth of a CPU, more threads only crowd out page renders and queries.
sharp.concurrency(1);

/**
 * Product photos uploaded from the admin.
 *
 * Every upload is decoded and re-encoded rather than stored as received:
 *
 *  - **Size.** Phone photos arrive at 3–8 MB and 4000+ px. They're stored in
 *    Postgres (the host's disk is wiped on every deploy), so they're scaled to
 *    fit 1600 px — about twice the widest slot the site shows them in — which
 *    brings them to a couple of hundred KB.
 *  - **Privacy.** Camera EXIF includes the GPS position the photo was taken
 *    at, which for a home bakery is the baker's home. Re-encoding drops all
 *    metadata (sharp's default), after applying the orientation flag so
 *    portrait shots stay upright.
 *  - **Safety.** Only JPEG, PNG and WebP are accepted: what the admin's photo
 *    picker offers, and what phones hand over (iPhones convert HEIC to JPEG
 *    as the photo is picked). The format is read from the file's own bytes,
 *    not the name or the browser's claimed type, and SVG — which can carry
 *    script — is refused.
 *
 * Output is always JPEG: it's what WhatsApp and Facebook link previews handle
 * best, and next/image serves WebP versions to browsers anyway.
 */

/** ~50 MP: a full-resolution phone shot, refusing decompression bombs. */
const MAX_INPUT_PIXELS = 50_000_000;
const JPEG_QUALITY = 82;
/** Ample for a full-size photo on a small, slow server; stops a hung decode. */
const DECODE_TIMEOUT_SECONDS = 60;

/**
 * Decoding a 50 MP PNG can take ~200 MB, and the server is a small instance,
 * so photos are decoded one at a time: two uploads at once wait in turn
 * rather than doubling the peak. (JPEGs are decoded at reduced size and cost
 * far less.) A few may wait; more than that means something is wrong, and
 * they're turned away with QueueFullError rather than queued without end.
 */
const decodeOneAtATime = oneAtATime({ limit: 4 });

/** sharp's names for the accepted formats. */
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

const UNREADABLE =
  "We couldn't read that file as a photo. Please choose a JPEG, PNG or WebP image.";
const TOO_SLOW = "That photo took too long to process. Please try a smaller one.";

/** A problem with the upload itself; the message is safe to show the baker. */
export class ImageRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageRejectedError";
  }
}

export type ProcessedPhoto = {
  data: Buffer;
  width: number;
  height: number;
  byteSize: number;
  mimeType: "image/jpeg";
};

/**
 * Checks an upload and re-encodes it as a JPEG no larger than PHOTO_MAX_EDGE.
 * Throws ImageRejectedError, with a message for the baker, for anything wrong
 * with the file; QueueFullError when too many photos are already waiting.
 */
export async function processProductPhoto(
  input: Uint8Array,
  { maxBytes = MAX_UPLOAD_BYTES, maxInputPixels = MAX_INPUT_PIXELS } = {},
): Promise<ProcessedPhoto> {
  checkSize(input, maxBytes);
  await checkHeader(input, maxInputPixels);
  return decodeOneAtATime(() => reencode(input, maxInputPixels));
}

function checkSize(input: Uint8Array, maxBytes: number): void {
  if (input.byteLength === 0) {
    throw new ImageRejectedError("That file is empty. Please choose the photo again.");
  }
  if (input.byteLength > maxBytes) {
    const limit = Math.round(maxBytes / (1024 * 1024));
    throw new ImageRejectedError(`That photo is over ${limit} MB. Please choose a smaller one.`);
  }
}

/** Reads the header only: no pixels are decoded until these checks pass. */
async function checkHeader(input: Uint8Array, maxInputPixels: number): Promise<void> {
  let meta: sharp.Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new ImageRejectedError(UNREADABLE);
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new ImageRejectedError(UNREADABLE);
  }
  if (!meta.width || !meta.height || meta.width * meta.height > maxInputPixels) {
    throw new ImageRejectedError(
      "That photo is too large to process. Please resize it (under 50 megapixels) and try again.",
    );
  }
}

async function reencode(input: Uint8Array, maxInputPixels: number): Promise<ProcessedPhoto> {
  try {
    const { data, info } = await sharp(input, {
      limitInputPixels: maxInputPixels,
      // Camera files often carry harmless warnings; only give up on real errors.
      failOn: "error",
    })
      .timeout({ seconds: DECODE_TIMEOUT_SECONDS })
      .autoOrient()
      .resize({ width: PHOTO_MAX_EDGE, height: PHOTO_MAX_EDGE, fit: "inside", withoutEnlargement: true })
      // JPEG has no transparency; without this, transparent PNG areas go black.
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    return { data, width: info.width, height: info.height, byteSize: data.byteLength, mimeType: "image/jpeg" };
  } catch (error) {
    // The header read fine, so this is usually a damaged or cut-off file. Logged
    // all the same: if every photo starts failing here, the log is where it shows.
    console.error("Photo upload: couldn't re-encode,", describeError(error));
    // sharp passes on libvips' wording, "timeout: 40% complete". Should that
    // ever change, a timeout is reported as an unreadable photo: still refused.
    const timedOut = error instanceof Error && /timeout/i.test(error.message);
    throw new ImageRejectedError(timedOut ? TOO_SLOW : UNREADABLE);
  }
}
