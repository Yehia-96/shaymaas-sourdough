"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { MAX_PHOTOS_PER_PRODUCT } from "@/lib/catalogue";
import { PhotoCard, type ChangePhoto, type Photo, type PhotoIntent } from "./PhotoCard";
import {
  ADD_PHOTOS,
  NO_FEEDBACK,
  sendPhotoChange,
  useFocusReturn,
  usePhotoUploads,
  type Feedback,
  type Progress,
} from "./photo-hooks";

/**
 * A loaf's photos: upload, describe, reorder, choose the main one, delete.
 *
 * Unlike the details form there's no Save button — each change is applied as
 * soon as it's made, and the page refreshes with the result.
 */
export function PhotoManager({ productId, photos }: { productId: string; photos: Photo[] }) {
  const router = useRouter();
  // Separate, so "Saving…" means a change is being saved, not a page refresh.
  const [pending, startTransition] = useTransition();
  const [refreshing, startRefresh] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(NO_FEEDBACK);
  const section = useRef<HTMLElement>(null);

  const room = MAX_PHOTOS_PER_PRODUCT - photos.length;
  // Shows each photo as it lands while the rest carry on.
  const refresh = () => startRefresh(() => router.refresh());
  const { progress, upload } = usePhotoUploads(productId, room, setFeedback, refresh);
  const locked = progress !== null || pending || refreshing;
  const remember = useFocusReturn(section, photos, locked);

  function change(photo: Photo, intent: PhotoIntent, alt?: string): Promise<boolean> {
    if (locked) return Promise.resolve(false);
    if (intent === "delete" && !window.confirm("Delete this photo? It disappears from the website straight away.")) {
      return Promise.resolve(false);
    }

    const body = new FormData();
    body.set("imageId", photo.id);
    body.set("intent", intent);
    if (alt !== undefined) body.set("alt", alt);

    remember(photo, intent);
    setFeedback(NO_FEEDBACK);
    return new Promise((resolve) => {
      startTransition(async () => resolve(await sendPhotoChange(body, intent, setFeedback)));
    });
  }

  return (
    <section ref={section} aria-labelledby="photos-heading" className="rounded-admin border border-line bg-card p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PhotosIntro />
        <AddPhotos full={room <= 0} locked={locked} onChoose={upload} />
      </div>
      <PhotoFeedback feedback={feedback} progress={progress} saving={pending} />
      <PhotoList photos={photos} locked={locked} onChange={change} />
    </section>
  );
}

function PhotosIntro() {
  return (
    <div className="max-w-[520px]">
      <h2 id="photos-heading" className="font-serif text-[25px] text-ink">
        Photos
      </h2>
      <p className="mt-1 text-base text-body">
        The first photo is the main one: it&rsquo;s on the homepage card and leads the loaf&rsquo;s
        own page. Up to {MAX_PHOTOS_PER_PRODUCT}, and changes show straight away.
      </p>
    </div>
  );
}

function AddPhotos({ full, locked, onChoose }: { full: boolean; locked: boolean; onChoose: (files: File[]) => void }) {
  const inert = locked || full;
  return (
    <label
      className={`inline-flex min-h-11 items-center rounded-full bg-dark px-6 py-3 text-[15px] font-medium text-page transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/40 ${
        inert ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-dark-hover"
      }`}
    >
      {full ? `${MAX_PHOTOS_PER_PRODUCT} photos — delete one to add more` : "+ Add photos"}
      <input
        data-focus-key={ADD_PHOTOS}
        type="file"
        // Listing types (not image/*) makes iPhones convert HEIC photos to
        // JPEG as they're picked.
        accept="image/jpeg,image/png,image/webp"
        multiple
        aria-disabled={inert}
        className="sr-only"
        // Stops the file picker opening, without the focus loss of `disabled`.
        onClick={(event) => {
          if (inert) event.preventDefault();
        }}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          // Cleared straight away, so the same photo can be chosen again.
          event.currentTarget.value = "";
          if (files.length > 0) onChoose(files);
        }}
      />
    </label>
  );
}

function PhotoFeedback({ feedback, progress, saving }: { feedback: Feedback; progress: Progress | null; saving: boolean }) {
  const { errors, notice } = feedback;
  return (
    <>
      <p role="status" className="mt-3 min-h-6 text-[15px] text-body">
        {progress
          ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
          : saving
            ? "Saving…"
            : notice}
      </p>

      {/* Always in the page, so screen readers announce what appears in it. */}
      <div
        role="alert"
        className={
          errors.length > 0
            ? "mb-4 rounded-tile-sm bg-status-new-bg px-4 py-3 text-[15px] leading-[1.6] text-status-new-fg"
            : undefined
        }
      >
        {errors.map((error, index) => (
          <p key={index}>{error}</p>
        ))}
      </div>
    </>
  );
}

function PhotoList({ photos, locked, onChange }: { photos: Photo[]; locked: boolean; onChange: ChangePhoto }) {
  if (photos.length === 0) {
    return (
      <p className="rounded-tile border border-dashed border-line-button bg-page p-8 text-center text-base text-body">
        No photos yet. Until there is one, the website shows an empty space where this loaf&rsquo;s photo
        would be.
      </p>
    );
  }
  return (
    <ol className="grid grid-cols-3 gap-4 max-md:grid-cols-2 max-sm:grid-cols-1">
      {photos.map((photo, index) => (
        <PhotoCard
          key={photo.id}
          photo={photo}
          position={index}
          count={photos.length}
          locked={locked}
          onChange={onChange}
        />
      ))}
    </ol>
  );
}
