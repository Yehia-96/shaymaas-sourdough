"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { reconcileBasket, type BasketLine, type CatalogueVariant } from "@/lib/basket-sync";

/**
 * The basket is keyed by ProductVariant (product × size), not by product.
 *
 * The prototype keyed quantity by product alone — `qty: { classic: 1, ... }` —
 * which left no way to order a mini loaf at all: the homepage mini panel is
 * display-only and the checkout hard-codes "Large" on every row. Since the
 * domain model and the printed price list are both variant-shaped, the basket
 * is too.
 *
 * Line entries carry a display snapshot (name, price, image) so the basket can
 * render without refetching. Money shown here is indicative only — the server
 * reprices every submission from the database and ignores whatever the client
 * calculated.
 *
 * Because the baker can change prices and photos from the admin, a stored
 * basket is reconciled against the live catalogue when it loads: snapshots are
 * refreshed and loaves no longer on sale are taken out (and reported, so the
 * checkout can say so). See `src/lib/basket-sync.ts`.
 */

export type { BasketLine, CatalogueVariant };

export type BasketSnapshot = Omit<BasketLine, "quantity">;

export type Slicing = "whole" | "sliced";

const MAX_PER_LINE = 20; // matches the server-side validation cap

type BasketContextValue = {
  lines: BasketLine[];
  count: number;
  totalEgp: number;
  /** True until localStorage has been read, so the UI can avoid a flash. */
  ready: boolean;
  /**
   * Slicing is one value per *order*, not per loaf — that's how `Order.slicing`
   * is modelled and how the checkout collects it. The design also puts slicing
   * pills on the product page, so the two are views of this single value:
   * choosing "Sliced" on any product sets it for the whole order.
   */
  slicing: Slicing;
  setSlicing: (next: Slicing) => void;
  quantityOf: (variantId: string) => number;
  setQuantity: (variant: BasketSnapshot, quantity: number) => void;
  adjust: (variant: BasketSnapshot, delta: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  /** Lines taken out on load because those loaves are no longer on sale. */
  unavailable: BasketLine[];
  dismissUnavailable: () => void;
};

const BasketContext = createContext<BasketContextValue | null>(null);

const STORAGE_KEY = "shaymaas.basket.v1";
// Separate key so the basket's stored shape stays a plain array of lines.
const SLICING_KEY = "shaymaas.slicing.v1";

function load(): BasketLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Stored data is user-writable; keep only entries that still look right.
    return parsed.filter(
      (l): l is BasketLine =>
        !!l &&
        typeof l === "object" &&
        typeof (l as BasketLine).variantId === "string" &&
        Number.isInteger((l as BasketLine).quantity) &&
        (l as BasketLine).quantity > 0,
    );
  } catch {
    return [];
  }
}

export function BasketProvider({
  children,
  catalogue,
}: {
  children: React.ReactNode;
  /** Every variant on sale, as the page was rendered. Omit to skip reconciling. */
  catalogue?: CatalogueVariant[];
}) {
  const [lines, setLines] = useState<BasketLine[]>([]);
  const [slicing, setSlicingState] = useState<Slicing>("whole");
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState<BasketLine[]>([]);

  // Reconciled once, against the catalogue the first page was rendered with.
  const initialCatalogue = useRef(catalogue);

  // Read after mount: server and first client render must match, and
  // localStorage doesn't exist on the server.
  useEffect(() => {
    const stored = load();
    if (initialCatalogue.current) {
      const result = reconcileBasket(stored, initialCatalogue.current);
      setLines(result.lines);
      setUnavailable(result.dropped);
    } else {
      setLines(stored);
    }
    const storedSlicing = window.localStorage.getItem(SLICING_KEY);
    if (storedSlicing === "whole" || storedSlicing === "sliced") setSlicingState(storedSlicing);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
      window.localStorage.setItem(SLICING_KEY, slicing);
    } catch {
      // Private browsing or a full quota — the basket still works in memory.
    }
  }, [lines, slicing, ready]);

  const setSlicing = useCallback((next: Slicing) => setSlicingState(next), []);

  const setQuantity = useCallback((variant: BasketSnapshot, quantity: number) => {
    const clamped = Math.max(0, Math.min(MAX_PER_LINE, Math.trunc(quantity)));
    setLines((current) => {
      const rest = current.filter((l) => l.variantId !== variant.variantId);
      if (clamped === 0) return rest;

      const existing = current.find((l) => l.variantId === variant.variantId);
      const line: BasketLine = { ...variant, quantity: clamped };
      // Keep position stable so a stepper doesn't make rows jump around.
      return existing
        ? current.map((l) => (l.variantId === variant.variantId ? line : l))
        : [...rest, line];
    });
  }, []);

  const adjust = useCallback((variant: BasketSnapshot, delta: number) => {
    setLines((current) => {
      const existing = current.find((l) => l.variantId === variant.variantId);
      const next = Math.max(0, Math.min(MAX_PER_LINE, (existing?.quantity ?? 0) + delta));
      if (next === 0) return current.filter((l) => l.variantId !== variant.variantId);
      if (existing) {
        return current.map((l) =>
          l.variantId === variant.variantId ? { ...l, quantity: next } : l,
        );
      }
      return [...current, { ...variant, quantity: next }];
    });
  }, []);

  const remove = useCallback((variantId: string) => {
    setLines((current) => current.filter((l) => l.variantId !== variantId));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const dismissUnavailable = useCallback(() => setUnavailable([]), []);

  const value = useMemo<BasketContextValue>(() => {
    const quantities = new Map(lines.map((l) => [l.variantId, l.quantity]));
    return {
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      totalEgp: lines.reduce((n, l) => n + l.quantity * l.priceEgp, 0),
      ready,
      slicing,
      setSlicing,
      quantityOf: (variantId) => quantities.get(variantId) ?? 0,
      setQuantity,
      adjust,
      remove,
      clear,
      unavailable,
      dismissUnavailable,
    };
  }, [lines, ready, slicing, setSlicing, setQuantity, adjust, remove, clear, unavailable, dismissUnavailable]);

  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>;
}

export function useBasket(): BasketContextValue {
  const context = useContext(BasketContext);
  if (!context) throw new Error("useBasket must be used inside <BasketProvider>");
  return context;
}

/** Payload for POST /api/orders — ids and quantities only, never money. */
export function toOrderItems(lines: BasketLine[]) {
  return lines.map((l) => ({ productVariantId: l.variantId, quantity: l.quantity }));
}
