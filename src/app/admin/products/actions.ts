"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { Prisma, type LoafSize } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fieldErrors } from "@/lib/validation";
import {
  PRODUCT_FIELDS,
  loafDeleteBlocker,
  movePhoto,
  photoAltInput,
  productInput,
  slugify,
  uniqueSlug,
  type PhotoMove,
  type ProductInput,
} from "@/lib/catalogue";
import { deleteLoafUnlessOrdered, lockProduct, normalisePhotoOrder } from "@/lib/admin-catalogue";
import { describeError } from "@/lib/errors";

/**
 * Catalogue editing: prices, copy, sizes on sale, visibility, the photos'
 * order and descriptions, and deleting a loaf nobody has ordered. New photos
 * arrive through /api/product-photos/[id] instead; that route explains why.
 *
 * Every action starts with requireAdmin(). Server Actions are public POST
 * endpoints that happen to look like functions, so being called from an admin
 * page proves nothing.
 *
 * Price changes only affect orders placed afterwards: `OrderItem` snapshots
 * the unit price at submission, and the server reprices every new order from
 * the database. Nothing here touches order history.
 *
 * An unexpected failure (usually the database) is logged here in one line and
 * reported to the baker as "please try again", instead of replacing the page
 * with an error screen and losing what she typed.
 */

const TRY_AGAIN = "Couldn't save just now. Please try again in a moment.";

function logFailure(what: string, error: unknown) {
  console.error(`Admin: couldn't ${what},`, describeError(error));
}

/** The record a save needed has gone, e.g. deleted from another tab meanwhile. */
function isMissingRecord(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2003")
  );
}

/** Every public page shows catalogue data, so refresh them all. */
function refreshSite() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Details, prices and visibility
// ---------------------------------------------------------------------------

export type ProductFormState = {
  status: "idle" | "saved" | "error";
  errors: Record<string, string>;
  message?: string;
};

const LOAF_GONE: ProductFormState = {
  status: "error",
  errors: {},
  message: "This loaf no longer exists. Go back to the product list.",
};

function copyFields(input: ProductInput) {
  return {
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
    ingredientsEn: input.ingredientsEn,
    ingredientsAr: input.ingredientsAr,
    isActive: input.isActive,
  };
}

/**
 * A size switched off with its price box left blank keeps its last price, so
 * switching it back on later doesn't need it retyped.
 */
function saveVariant(productId: string, size: LoafSize, priceEgp: number | null, onSale: boolean) {
  return db.productVariant.upsert({
    where: { productId_size: { productId, size } },
    update: { isActive: onSale, ...(priceEgp !== null ? { priceEgp } : {}) },
    create: { productId, size, priceEgp: priceEgp ?? 0, isActive: onSale },
  });
}

const productIdInput = z.string().min(1).max(64);

export async function saveProduct(
  _previous: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();

  const raw = Object.fromEntries(PRODUCT_FIELDS.map((key) => [key, formData.get(key) ?? ""]));
  const parsed = productInput.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      errors: fieldErrors(parsed.error),
      message: "Please check the fields marked above.",
    };
  }

  const rawId = formData.get("productId");
  if (rawId !== null) return updateProduct(rawId, parsed.data);

  let id: string;
  try {
    id = await createProduct(parsed.data);
  } catch (error) {
    logFailure("add a loaf", error);
    return { status: "error", errors: {}, message: TRY_AGAIN };
  }
  refreshSite();
  // Straight on to the photos. Outside the try: redirect() works by throwing.
  redirect(`/admin/products/${id}?added=1`);
}

async function updateProduct(rawId: FormDataEntryValue, input: ProductInput): Promise<ProductFormState> {
  const productId = productIdInput.safeParse(rawId);
  if (!productId.success) return LOAF_GONE;

  try {
    const exists = await db.product.findUnique({ where: { id: productId.data }, select: { id: true } });
    if (!exists) return LOAF_GONE;

    await db.$transaction([
      db.product.update({ where: { id: productId.data }, data: copyFields(input) }),
      saveVariant(productId.data, "large", input.largePrice, input.largeOnSale),
      saveVariant(productId.data, "mini", input.miniPrice, input.miniOnSale),
    ]);
  } catch (error) {
    if (isMissingRecord(error)) return LOAF_GONE;
    logFailure("save a loaf", error);
    return { status: "error", errors: {}, message: TRY_AGAIN };
  }

  refreshSite();
  return { status: "saved", errors: {}, message: "Saved. The website shows the change straight away." };
}

async function createProduct(input: ProductInput): Promise<string> {
  const taken = new Set((await db.product.findMany({ select: { slug: true } })).map((p) => p.slug));
  const last = await db.product.aggregate({ _max: { sortOrder: true } });

  // A slug can still be taken between the read above and the insert; step on
  // to the next free one rather than failing the form.
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = uniqueSlug(slugify(input.nameEn), taken);
    try {
      const product = await db.product.create({
        data: {
          slug,
          ...copyFields(input),
          sortOrder: (last._max.sortOrder ?? -1) + 1,
          variants: {
            create: [
              { size: "large", priceEgp: input.largePrice ?? 0, isActive: input.largeOnSale },
              { size: "mini", priceEgp: input.miniPrice ?? 0, isActive: input.miniOnSale },
            ],
          },
        },
        select: { id: true },
      });
      return product.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        taken.add(slug);
        continue;
      }
      throw error;
    }
  }
  throw new Error("Could not find a free slug for the new product");
}

// ---------------------------------------------------------------------------
// Photos: descriptions, order, deleting
// ---------------------------------------------------------------------------

export type PhotoActionResult = { ok: true } | { ok: false; error: string };

const ALREADY_REMOVED: PhotoActionResult = {
  ok: false,
  error: "That photo has already been removed. Reload the page.",
};

const photoChange = z.object({
  imageId: z.string().min(1).max(64),
  intent: z.enum(["save-alt", "make-main", "move-earlier", "move-later", "delete"]),
  alt: z.string().optional(),
});

type PhotoChange = z.infer<typeof photoChange>;
type PhotoRef = { id: string; productId: string; productName: string };

export async function updateProductPhoto(formData: FormData): Promise<PhotoActionResult> {
  await requireAdmin();

  const parsed = photoChange.safeParse({
    imageId: formData.get("imageId"),
    intent: formData.get("intent"),
    alt: formData.get("alt") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: "Something went wrong. Please reload the page." };

  try {
    const image = await db.productImage.findUnique({
      where: { id: parsed.data.imageId },
      select: { id: true, productId: true, product: { select: { nameEn: true } } },
    });
    if (!image) return ALREADY_REMOVED;

    const photo = { id: image.id, productId: image.productId, productName: image.product.nameEn };
    const result = await applyPhotoChange(photo, parsed.data);
    if (result.ok) refreshSite();
    return result;
  } catch (error) {
    logFailure(`change a photo (${parsed.data.intent})`, error);
    return { ok: false, error: TRY_AGAIN };
  }
}

function applyPhotoChange(photo: PhotoRef, change: PhotoChange): Promise<PhotoActionResult> {
  switch (change.intent) {
    case "save-alt":
      return saveAlt(photo, change.alt ?? "");
    case "delete":
      return deletePhoto(photo);
    default:
      return reorderPhoto(photo, change.intent);
  }
}

async function saveAlt(photo: PhotoRef, rawAlt: string): Promise<PhotoActionResult> {
  const alt = photoAltInput.safeParse(rawAlt);
  if (!alt.success) return { ok: false, error: alt.error.issues[0]?.message ?? "Please shorten it." };

  const { count } = await db.productImage.updateMany({
    where: { id: photo.id },
    // Blank falls back to the loaf's name: an image needs *some* description.
    data: { alt: alt.data || photo.productName },
  });
  return count === 0 ? ALREADY_REMOVED : { ok: true };
}

async function deletePhoto(photo: PhotoRef): Promise<PhotoActionResult> {
  await db.$transaction(async (tx) => {
    await lockProduct(tx, photo.productId);
    // The stored file is deleted with it (ImageUpload cascades). deleteMany:
    // a second click, or another tab, may have got there first.
    await tx.productImage.deleteMany({ where: { id: photo.id } });
    await normalisePhotoOrder(tx, photo.productId);
  });
  return { ok: true };
}

async function reorderPhoto(photo: PhotoRef, move: PhotoMove): Promise<PhotoActionResult> {
  await db.$transaction(async (tx) => {
    await lockProduct(tx, photo.productId);
    const photos = await tx.productImage.findMany({
      where: { productId: photo.productId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true },
    });

    const order = movePhoto(
      photos.map((other) => other.id),
      photo.id,
      move,
    );
    if (order) await normalisePhotoOrder(tx, photo.productId, order);
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Deleting a loaf
// ---------------------------------------------------------------------------

export type DeleteLoafResult = { ok: false; error: string };

/**
 * Deletes a loaf for good, with its sizes and photos, unless it's been
 * ordered (see lib/admin-catalogue.ts). Called with the loaf's id once the
 * baker has confirmed in the page, not from a form.
 *
 * Done, it goes to the product list in place of the edit page, which no
 * longer exists (Back would only find a missing page). Only a refusal comes
 * back. A loaf that had already gone, deleted from another tab say, counts as
 * done.
 */
export async function deleteProduct(rawId: unknown): Promise<DeleteLoafResult> {
  const admin = await requireAdmin();

  const productId = productIdInput.safeParse(rawId);
  if (!productId.success) return { ok: false, error: "Something went wrong. Please reload the page." };

  let outcome: Awaited<ReturnType<typeof deleteLoafUnlessOrdered>>;
  try {
    outcome = await db.$transaction((tx) => deleteLoafUnlessOrdered(tx, productId.data));
  } catch (error) {
    logFailure("delete a loaf", error);
    return { ok: false, error: "Couldn't delete it just now. Please try again in a moment." };
  }

  const blocker = loafDeleteBlocker(outcome.orders);
  if (blocker) return { ok: false, error: blocker };

  // A delete can't be undone, so the server log says when it happened, and who.
  if (outcome.deleted) console.info(`Admin: loaf ${productId.data} deleted by admin ${admin.id}.`);
  refreshSite();
  // Outside the try: redirect() works by throwing.
  redirect("/admin/products?deleted=1", RedirectType.replace);
}
