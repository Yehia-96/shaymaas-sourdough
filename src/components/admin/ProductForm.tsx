"use client";

import { useActionState } from "react";
import type { LoafSize } from "@prisma/client";
import { Field } from "@/components/order/Field";
import { AdminSection } from "./AdminSection";
import { TextArea, TextInput } from "./fields";
import { SaveBar, useFocusFirstInvalid, useGuardedSubmit } from "./SaveBar";
import { saveProduct, type ProductFormState } from "@/app/admin/products/actions";
import { SIZE_LABEL } from "@/lib/format";

/**
 * A loaf's prices, sizes on sale, visibility and copy — one form, one Save.
 * Photos are managed separately (see PhotoManager) because each photo change
 * takes effect immediately.
 */

export type ProductFormValues = {
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  ingredientsEn: string;
  ingredientsAr: string;
  /** Null when there's no meaningful price yet (a size never put on sale). */
  largePrice: number | null;
  miniPrice: number | null;
  largeOnSale: boolean;
  miniOnSale: boolean;
  isActive: boolean;
};

type SectionProps = { values: ProductFormValues; errors: Record<string, string> };

const INITIAL: ProductFormState = { status: "idle", errors: {} };

const ERROR_TEXT = "mt-[6px] block text-[13px] text-accent";

export function ProductForm({ productId, values }: { productId?: string; values: ProductFormValues }) {
  const [state, formAction, pending] = useActionState(saveProduct, INITIAL);
  const form = useFocusFirstInvalid(state);
  const handleSubmit = useGuardedSubmit(formAction, pending, state);

  const props = { values, errors: state.errors };
  const prices = <PricesSection key="prices" {...props} />;
  const visibility = <VisibilitySection key="visibility" {...props} />;
  const copy = <CopySection key="copy" {...props} />;
  // Editing is mostly price changes, so those lead; a new loaf starts with
  // its name.
  const sections = productId ? [prices, visibility, copy] : [copy, prices, visibility];

  // noValidate: the server decides what's acceptable and its messages are
  // the ones announced next to each field.
  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="grid gap-[22px]">
      {productId && <input type="hidden" name="productId" value={productId} />}
      {sections}

      <SaveBar label={productId ? "Save changes" : "Add loaf"} pending={pending} state={state} />
    </form>
  );
}

function PricesSection({ values, errors }: SectionProps) {
  return (
    <AdminSection
      title="Prices & sizes"
      description="Whole Egyptian pounds. A size that isn't on sale disappears from the site. Orders already sent keep the price they were placed at."
    >
      <SizeFields size="large" price={values.largePrice} onSale={values.largeOnSale} error={errors.largePrice} />
      <SizeFields size="mini" price={values.miniPrice} onSale={values.miniOnSale} error={errors.miniPrice} />
    </AdminSection>
  );
}

function SizeFields({
  size,
  price,
  onSale,
  error,
}: {
  size: LoafSize;
  price: number | null;
  onSale: boolean;
  error?: string;
}) {
  const label = SIZE_LABEL[size];
  return (
    <div className="rounded-tile border border-line bg-page p-4">
      <Field id={`${size}Price`} label={`${label.en} (${label.grams}) — price in EGP`} error={error}>
        {(p) => (
          <input
            {...p}
            name={`${size}Price`}
            // Text rather than number: "1,200" and Arabic-keyboard digits are
            // both accepted and normalised on the server.
            type="text"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={price ?? ""}
            placeholder="e.g. 180"
          />
        )}
      </Field>
      <label className="mt-3 flex min-h-11 items-center gap-3 text-[15px] text-body">
        <input
          type="checkbox"
          name={`${size}OnSale`}
          defaultChecked={onSale}
          className="size-5 accent-accent"
        />
        On sale
      </label>
    </div>
  );
}

function VisibilitySection({ values, errors }: SectionProps) {
  const error = errors.isActive;
  return (
    <AdminSection
      title="On the website"
      description="A hidden loaf disappears from the homepage and price list and can't be ordered. Nothing is deleted — tick the box again to bring it back."
    >
      <div className="col-span-2 max-sm:col-span-1">
        <label className="flex min-h-11 items-center gap-3 text-base text-ink">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={values.isActive}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "isActive-error" : undefined}
            className="size-5 accent-accent"
          />
          Show this loaf on the website
        </label>
        {error && (
          <span id="isActive-error" role="alert" className={ERROR_TEXT}>
            {error}
          </span>
        )}
      </div>
    </AdminSection>
  );
}

function CopySection({ values: v, errors: e }: SectionProps) {
  return (
    <AdminSection title="Name & description" description="Shown on the loaf's own page, the price list and in the basket.">
      <TextInput
        name="nameEn"
        label="Name (English)"
        value={v.nameEn}
        error={e.nameEn}
        input={{ placeholder: "Rosemary Sourdough" }}
      />
      <TextInput name="nameAr" label="Name (Arabic)" value={v.nameAr} error={e.nameAr} arabic />
      <TextArea name="descriptionEn" label="Description (English)" value={v.descriptionEn} error={e.descriptionEn} rows={4} wide />
      <TextArea
        name="descriptionAr"
        label="Description (Arabic)"
        value={v.descriptionAr}
        error={e.descriptionAr}
        rows={4}
        wide
        arabic
      />
      <TextArea name="ingredientsEn" label="Ingredients (English)" value={v.ingredientsEn} error={e.ingredientsEn} rows={3} />
      <TextArea name="ingredientsAr" label="Ingredients (Arabic)" value={v.ingredientsAr} error={e.ingredientsAr} rows={3} arabic />
    </AdminSection>
  );
}
