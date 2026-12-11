import { useEffect, useRef, useState, type RefObject } from "react";
import { updateProductPhoto } from "@/app/admin/products/actions";
import { MAX_PHOTOS_PER_PRODUCT, MAX_UPLOAD_BYTES } from "@/lib/catalogue";
import { focusKey, type Photo, type PhotoIntent } from "./PhotoCard";
import { SIGNED_OUT, UPLOAD_LIMIT_MB, sendPhoto, shrinkPhoto } from "./photo-upload";

/** The logic behind PhotoManager: uploads, photo changes, and focus. */

export type Feedback = { errors: string[]; notice: string };
export const NO_FEEDBACK: Feedback = { errors: [], notice: "" };
export type Progress = { done: number; total: number };

/** data-focus-key of the "Add photos" file input. */
export const ADD_PHOTOS = "add-photos";

/** Announced once a change has saved. */
const DONE: Record<PhotoIntent, string> = {
  "save-alt": "Description saved.",
  "make-main": "Main photo changed.",
  "move-earlier": "Photo moved earlier.",
  "move-later": "Photo moved later.",
  delete: "Photo deleted.",
};

/** Shrinks and sends one photo. Resolves to null once stored, or a message. */
async function addOne(productId: string, file: File): Promise<string | null> {
  try {
    const photo = await shrinkPhoto(file);
    if (photo.size > MAX_UPLOAD_BYTES) return `It's over ${UPLOAD_LIMIT_MB} MB. Please choose a smaller photo.`;
    return await sendPhoto(productId, photo, file.name);
  } catch {
    return "Something went wrong with that photo. Please try again.";
  }
}

const addedNotice = (added: number) =>
  added === 0 ? "" : added === 1 ? "Photo added." : `${added} photos added.`;

/**
 * Uploads chosen photos one at a time (on a phone connection several large
 * requests at once are more likely to fail than to finish), refreshing the
 * page as each one lands.
 */
export function usePhotoUploads(productId: string, room: number, setFeedback: (f: Feedback) => void, refresh: () => void) {
  const [progress, setProgress] = useState<Progress | null>(null);

  async function upload(files: File[]) {
    const chosen = files.slice(0, Math.max(0, room));
    const problems =
      files.length > chosen.length
        ? [`Only ${chosen.length} of those fitted. A loaf can have up to ${MAX_PHOTOS_PER_PRODUCT} photos.`]
        : [];
    let added = 0;

    setFeedback(NO_FEEDBACK);
    setProgress({ done: 0, total: chosen.length });
    try {
      for (const [index, file] of chosen.entries()) {
        const problem = await addOne(productId, file);
        if (problem === SIGNED_OUT) {
          // The rest would only fail the same way.
          problems.push(problem);
          break;
        }
        if (problem) problems.push(`${file.name}: ${problem}`);
        else {
          added += 1;
          refresh();
        }
        setProgress({ done: index + 1, total: chosen.length });
      }
    } finally {
      // Whatever happened, unlock the photo buttons again.
      setProgress(null);
      setFeedback({ errors: problems, notice: addedNotice(added) });
    }
  }

  return { progress, upload };
}

/** Sends one change (description, order, delete) and reports how it went. */
export async function sendPhotoChange(
  body: FormData,
  intent: PhotoIntent,
  setFeedback: (f: Feedback) => void,
): Promise<boolean> {
  try {
    const result = await updateProductPhoto(body);
    setFeedback(result.ok ? { errors: [], notice: DONE[intent] } : { errors: [result.error], notice: "" });
    return result.ok;
  } catch {
    setFeedback({ errors: ["That didn't go through. Check your connection and try again."], notice: "" });
    return false;
  }
}

function fallbackKeys(photos: Photo[], photo: Photo, intent: PhotoIntent): (string | undefined)[] {
  if (intent !== "delete") {
    return [focusKey(photo.id, "later"), focusKey(photo.id, "earlier"), focusKey(photo.id, "delete")];
  }
  const index = photos.findIndex((p) => p.id === photo.id);
  const neighbour = photos[index + 1] ?? photos[index - 1];
  return [neighbour && focusKey(neighbour.id, "delete"), ADD_PHOTOS];
}

/**
 * A deleted photo, or a reordered one, can take keyboard focus with it. Call
 * the returned `remember` as a change starts; once the page has refreshed,
 * focus goes back to the same control, or the nearest one still there.
 */
export function useFocusReturn(section: RefObject<HTMLElement | null>, photos: Photo[], locked: boolean) {
  const candidates = useRef<string[]>([]);

  useEffect(() => {
    if (locked || candidates.current.length === 0) return;
    const keys = candidates.current;
    candidates.current = [];
    // Only if the change took it: focus somewhere else stays where it is.
    if (document.activeElement && document.activeElement !== document.body) return;
    const target = keys
      .map((key) => section.current?.querySelector<HTMLElement>(`[data-focus-key="${key}"]`))
      .find(Boolean);
    target?.focus();
  }, [locked, photos, section]);

  return function remember(photo: Photo, intent: PhotoIntent) {
    const current = document.activeElement?.closest<HTMLElement>("[data-focus-key]")?.dataset.focusKey;
    candidates.current = [current, ...fallbackKeys(photos, photo, intent)].filter(
      (key): key is string => Boolean(key),
    );
  };
}
