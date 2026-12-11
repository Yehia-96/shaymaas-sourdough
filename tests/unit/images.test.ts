import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { processProductPhoto, ImageRejectedError, PHOTO_MAX_EDGE } from "../../src/lib/images";

/** A plain test photo of the given size. */
function jpeg(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#c08040" } }).jpeg();
}

async function rejectsWith(input: Uint8Array, options?: Parameters<typeof processProductPhoto>[1]) {
  await assert.rejects(processProductPhoto(input, options), (error: unknown) => {
    assert.ok(error instanceof ImageRejectedError, `expected ImageRejectedError, got ${String(error)}`);
    assert.ok(error.message.length > 10, "the message should tell the baker what to do");
    return true;
  });
}

test("large photos are scaled down to fit the longest edge", async () => {
  const photo = await processProductPhoto(await jpeg(3000, 2000).toBuffer());
  assert.equal(photo.width, PHOTO_MAX_EDGE);
  assert.equal(photo.height, Math.round((2000 * PHOTO_MAX_EDGE) / 3000));
  assert.equal(photo.mimeType, "image/jpeg");
  assert.equal(photo.byteSize, photo.data.byteLength);
});

test("small photos are not enlarged", async () => {
  const photo = await processProductPhoto(await jpeg(800, 600).toBuffer());
  assert.deepEqual([photo.width, photo.height], [800, 600]);
});

test("output is always a JPEG, whatever came in", async () => {
  const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#fff" } }).png().toBuffer();
  const webp = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#fff" } }).webp().toBuffer();
  for (const input of [png, webp]) {
    const photo = await processProductPhoto(input);
    assert.equal((await sharp(photo.data).metadata()).format, "jpeg");
  }
});

test("transparent areas become white rather than black", async () => {
  const transparentPng = await sharp({
    create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toBuffer();

  const photo = await processProductPhoto(transparentPng);
  const { data } = await sharp(photo.data).raw().toBuffer({ resolveWithObject: true });
  assert.ok(data[0]! > 240 && data[1]! > 240 && data[2]! > 240, `pixel was ${data[0]},${data[1]},${data[2]}`);
});

test("EXIF is stripped, including GPS location from a phone camera", async () => {
  const withGps = await jpeg(64, 48)
    .withExif({
      IFD0: { Copyright: "Shaymaa" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "30/1 2/1 4400/100",
        GPSLongitudeRef: "E",
        GPSLongitude: "31/1 14/1 900/100",
      },
    })
    .toBuffer();
  assert.ok((await sharp(withGps).metadata()).exif, "the fixture should carry EXIF");

  const photo = await processProductPhoto(withGps);
  const meta = await sharp(photo.data).metadata();
  assert.equal(meta.exif, undefined);
  assert.equal(meta.xmp, undefined);
});

test("the camera's orientation flag is applied, so portrait shots stay upright", async () => {
  // Stored landscape with "rotate 90° clockwise on display", as phones do.
  const sideways = await jpeg(200, 100).withMetadata({ orientation: 6 }).toBuffer();
  const photo = await processProductPhoto(sideways);
  assert.deepEqual([photo.width, photo.height], [100, 200]);
  assert.equal((await sharp(photo.data).metadata()).orientation, undefined);
});

test("files that aren't photos are refused", async () => {
  await rejectsWith(new Uint8Array());
  await rejectsWith(new TextEncoder().encode("definitely not an image"));
  // SVG can carry script and is decoded by a different library; not accepted.
  await rejectsWith(
    new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
    ),
  );
  const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer();
  await rejectsWith(gif);
});

test("oversized uploads are refused before any decoding", async () => {
  const input = await jpeg(400, 400).toBuffer();
  await rejectsWith(input, { maxBytes: 100 });
  await rejectsWith(input, { maxInputPixels: 100_000 });
});

test("AVIF is refused like any format the photo picker doesn't offer", async () => {
  // Its decoder is a large extra attack surface, for files the admin's
  // picker never offers anyway.
  const avif = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#c08040" } })
    .avif()
    .toBuffer();
  await rejectsWith(avif);
});

test("a photo cut off part-way through (a failed transfer) is refused, not half-stored", async () => {
  const whole = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 40 } },
  })
    .jpeg()
    .toBuffer();
  await rejectsWith(whole.subarray(0, Math.floor(whole.byteLength / 2)));
});

test("photos uploaded at the same moment are all processed", async () => {
  const photos = await Promise.all([jpeg(2000, 1500), jpeg(1500, 2000), jpeg(900, 900)].map(async (p) =>
    processProductPhoto(await p.toBuffer()),
  ));
  assert.deepEqual(
    photos.map((p) => [p.width, p.height]),
    [[1600, 1200], [1200, 1600], [900, 900]],
  );
});
