"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteProduct } from "@/app/admin/products/actions";
import { loafDeleteBlocker, loafDeletionWarning } from "@/lib/catalogue";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * The foot of a loaf's edit page: deleting the loaf for good, after a
 * warning, or why it can't be deleted (someone has ordered it).
 */
export function DeleteLoaf({
  productId,
  name,
  photoCount,
  orderCount,
}: {
  productId: string;
  name: string;
  photoCount: number;
  orderCount: number;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const blocker = loafDeleteBlocker(orderCount);

  function remove() {
    setError("");
    startTransition(async () => {
      try {
        // Only a refusal comes back: once it's deleted, the product list opens.
        const result = await deleteProduct(productId);
        setError(result.error);
        // Someone may have ordered it since the page loaded: show it as it is now.
        router.refresh();
      } catch (thrown) {
        // That move to the product list arrives as a thrown redirect.
        unstable_rethrow(thrown);
        setError("That didn't go through. Check your connection and try again.");
      }
    });
  }

  return (
    <section aria-labelledby="delete-loaf-heading" className="rounded-admin border border-line bg-card p-6">
      <h2 id="delete-loaf-heading" className="font-serif text-[25px] text-ink">
        Delete this loaf
      </h2>
      {blocker ? (
        <p className="mt-1 text-base text-body">{blocker}</p>
      ) : (
        <>
          <p className="mt-1 mb-5 text-base text-body">
            Deletes it from the website and the admin for good, photos and all. If you might bake it
            again, hide it instead: untick &ldquo;Show this loaf on the website&rdquo; above.
          </p>
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="inline-flex min-h-11 items-center rounded-full border border-accent-hover px-6 text-[15px] font-medium text-accent-hover transition-colors hover:bg-accent-hover hover:text-page"
          >
            Delete this loaf&hellip;
          </button>
        </>
      )}

      <ConfirmDialog
        open={asking}
        title={`Delete ${name}?`}
        confirmLabel="Delete loaf"
        busyLabel="Deleting…"
        busy={pending}
        error={error}
        onConfirm={remove}
        onClose={() => {
          setAsking(false);
          setError("");
        }}
      >
        <p>{loafDeletionWarning(name, photoCount)}</p>
      </ConfirmDialog>
    </section>
  );
}
