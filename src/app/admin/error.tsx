"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef } from "react";
import { BackLink } from "@/components/admin/BackLink";

/**
 * Shown in place of an admin page that failed while moving between admin
 * pages, or on a request the admin page itself couldn't recover from, most
 * often because the database couldn't be reached for a moment. (A failed save
 * is reported inside its form instead, so nothing typed is lost. If the
 * database is down when a page is first opened, app/global-error.tsx shows
 * instead: the outer layout fails first.) Next.js logs the error itself on
 * the server.
 */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);

  // What was on screen has gone: start keyboard and screen-reader users at
  // the explanation instead of wherever focus was left.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  function tryAgain() {
    // reset() alone re-renders with the data that failed; refresh fetches it again.
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
      <BackLink href="/admin">← Back to the dashboard</BackLink>

      <div className="mx-auto max-w-[860px]">
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink focus:outline-none"
        >This page didn&rsquo;t load</h1>
        <p className="mb-7 max-w-[560px] text-base leading-[1.7] text-body">
          Something went wrong on our side, usually a brief problem reaching the database. Nothing
          already saved is affected.
        </p>
        <button
          type="button"
          onClick={tryAgain}
          className="rounded-full bg-cta px-8 py-4 text-base font-medium text-[#2a2015] transition-colors hover:bg-cta-hover"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
