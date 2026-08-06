"use client";

import { Stepper } from "./Stepper";
import { useBasket, type BasketSnapshot } from "@/components/basket/BasketProvider";

/**
 * Basket-bound stepper: what it shows is the quantity in the basket, and
 * changing it writes through immediately. Used on the product cards and the
 * order lines.
 *
 * The product page uses <Stepper> directly instead, because there the number
 * is a pending choice until "Add to order" is pressed.
 */
export function QtyStepper({
  variant,
  label,
  size = "md",
}: {
  variant: BasketSnapshot;
  label: string;
  size?: "md" | "lg";
}) {
  const { quantityOf, setQuantity, ready } = useBasket();

  return (
    <Stepper
      value={quantityOf(variant.variantId)}
      onChange={(next) => setQuantity(variant, next)}
      label={label}
      size={size}
      disabled={!ready}
    />
  );
}
