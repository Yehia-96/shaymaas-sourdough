"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/components/basket/BasketProvider";
import { formatEgp } from "@/lib/format";

/**
 * Dark sticky bar, shown only when the basket has something in it.
 *
 * Hidden on /order itself, where the summary card already carries the totals
 * and the bar would just sit on top of the submit button.
 */
export function StickyOrderBar({ leadTimeHours }: { leadTimeHours: number }) {
  const { count, totalEgp, clear, ready } = useBasket();
  const pathname = usePathname();

  if (!ready || count === 0 || pathname === "/order") return null;

  return (
    <div className="sticky bottom-0 z-10 mx-11 mb-[22px] flex items-center justify-between gap-4 rounded-admin bg-dark px-7 py-5 text-page shadow-bar max-md:mx-4 max-md:flex-col max-md:items-stretch max-md:gap-3">
      <p className="text-base">
        <span className="tabular-nums">{count}</span> in basket ·{" "}
        <b className="font-medium tabular-nums">{formatEgp(totalEgp)} EGP</b>{" "}
        <span className="text-[#b09c8a]">· baked to order, {leadTimeHours}h notice</span>
      </p>
      <div className="flex gap-3 text-[15px] max-md:justify-end">
        <button
          type="button"
          onClick={clear}
          className="rounded-full border border-[#5b4c3d] px-6 py-3 text-[#d8cabb] transition-colors hover:border-[#7a6853] hover:text-page"
        >
          Clear
        </button>
        <Link
          href="/order"
          className="rounded-full bg-cta px-[26px] py-3 font-medium text-[#2a2015] no-underline transition-colors hover:bg-cta-hover hover:no-underline"
        >
          Review order
        </Link>
      </div>
    </div>
  );
}
