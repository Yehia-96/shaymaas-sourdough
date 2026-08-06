import Link from "next/link";

/** Shared by the route-group 404 and the root one. */
export function NotFoundContent() {
  return (
    <div className="mx-auto max-w-2xl px-11 py-24 text-center max-md:px-5">
      <h1 className="font-serif text-title font-normal text-ink">We couldn&rsquo;t find that.</h1>
      <p lang="ar" className="mt-3 text-xl text-faint">
        الصفحة غير موجودة
      </p>
      <p className="mt-5 text-[17px] leading-[1.7] text-body">
        The page may have moved, or the loaf may have sold out and been retired from the menu.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-dark px-[30px] py-4 text-base font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
        >
          Back home
        </Link>
        <Link
          href="/price-list"
          className="rounded-full border border-line-button px-[30px] py-4 text-base text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
        >
          See the price list
        </Link>
      </div>
    </div>
  );
}
