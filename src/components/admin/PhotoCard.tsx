import Image from "next/image";

/**
 * One photo in the admin's photo list: the picture, its description, and the
 * buttons to reorder or delete it. Rendered by PhotoManager, which applies
 * the changes.
 *
 * The buttons are aria-disabled rather than disabled while a change is being
 * saved: a disabled button loses keyboard focus, which would throw a keyboard
 * user back to the top of the page after every click.
 */

export type Photo = { id: string; url: string; alt: string };
export type PhotoIntent = "save-alt" | "make-main" | "move-earlier" | "move-later" | "delete";
/**
 * Applies a change; resolves to whether it was saved. A delete is asked
 * about first, in the page, so it resolves false and is sent once confirmed.
 */
export type ChangePhoto = (photo: Photo, intent: PhotoIntent, alt?: string) => Promise<boolean>;
type Control = "alt" | "save" | "main" | "earlier" | "later" | "delete";

/** Marks a control so focus can be put back on it once a change has saved. */
export const focusKey = (photoId: string, control: Control) => `${photoId}:${control}`;

const PILL =
  "inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-[13px] text-body " +
  "transition-colors hover:border-accent hover:text-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-40 " +
  "aria-disabled:hover:border-line-strong aria-disabled:hover:text-body";

type CardProps = {
  photo: Photo;
  /** 0 for the main photo. */
  position: number;
  count: number;
  /** True while any photo change is being saved. */
  locked: boolean;
  onChange: ChangePhoto;
};

export function PhotoCard(props: CardProps) {
  const { photo, position } = props;
  return (
    <li className="flex flex-col rounded-tile border border-line bg-page p-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-tile-sm bg-panel">
        <Image
          src={photo.url}
          alt={photo.alt}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 280px"
          className="object-cover"
        />
        {position === 0 && (
          <span className="absolute top-2 left-2 rounded-full bg-dark px-3 py-1 text-xs font-medium text-page">
            Main photo
          </span>
        )}
      </div>
      <AltForm {...props} />
      <PhotoActions {...props} />
    </li>
  );
}

function AltForm({ photo, locked, onChange }: CardProps) {
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const alt = new FormData(form).get("alt");
    const typed = typeof alt === "string" ? alt : "";
    const saved = await onChange(photo, "save-alt", typed);
    // A blank box is saved as the loaf's name, which may be what was there
    // already, so nothing re-mounts the form: put the stored text back.
    if (saved && typed.trim() === "") form.reset();
  }

  return (
    // Re-mounted when the stored description changes, so the box shows it.
    <form key={photo.alt} className="mt-3" onSubmit={save}>
      <label htmlFor={`alt-${photo.id}`} className="block text-sm text-body">
        Description <span className="text-faint">(read out to blind visitors)</span>
      </label>
      <div className="mt-[6px] flex gap-2">
        <input
          id={`alt-${photo.id}`}
          data-focus-key={focusKey(photo.id, "alt")}
          name="alt"
          type="text"
          maxLength={200}
          defaultValue={photo.alt}
          className="min-w-0 flex-1 rounded-input border border-line-strong bg-card px-3 py-2 text-[15px] text-ink focus:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
        />
        <button type="submit" data-focus-key={focusKey(photo.id, "save")} aria-disabled={locked} className={PILL}>
          Save
        </button>
      </div>
    </form>
  );
}

function PhotoActions({ photo, position, count, locked, onChange }: CardProps) {
  const isMain = position === 0;
  const isLast = position === count - 1;
  const act = (intent: PhotoIntent, possible = true) => () => {
    if (possible) void onChange(photo, intent);
  };
  const button = (control: Control, disabled: boolean) => ({
    type: "button" as const,
    "data-focus-key": focusKey(photo.id, control),
    "aria-disabled": disabled,
  });

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {!isMain && (
        <button {...button("main", locked)} onClick={act("make-main")} className={PILL}>
          Make main
        </button>
      )}
      <button
        {...button("earlier", locked || isMain)}
        onClick={act("move-earlier", !isMain)}
        aria-label={`Move photo ${position + 1} earlier`}
        className={PILL}
      >
        ←
      </button>
      <button
        {...button("later", locked || isLast)}
        onClick={act("move-later", !isLast)}
        aria-label={`Move photo ${position + 1} later`}
        className={PILL}
      >
        →
      </button>
      <button {...button("delete", locked)} onClick={act("delete")} className={`${PILL} ml-auto text-accent`}>
        Delete
      </button>
    </div>
  );
}
