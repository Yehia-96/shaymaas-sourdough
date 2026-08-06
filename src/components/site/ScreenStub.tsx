import Link from "next/link";

/**
 * Placeholder for a designed screen that hasn't been built yet.
 *
 * Deliberately looks unfinished rather than half-finished — it renders the
 * handoff's spec for the screen so whoever picks it up can see what belongs
 * here, and nobody mistakes it for a real page.
 */
export function ScreenStub({
  screen,
  title,
  titleAr,
  summary,
  spec,
}: {
  /** Screen number in the handoff, for cross-referencing. */
  screen: number;
  title: string;
  titleAr: string;
  summary: string;
  spec: string[];
}) {
  return (
    <div className="mx-auto max-w-3xl px-11 py-16 max-md:px-5">
      <p className="font-mono text-[13px] text-accent">
        [screen {screen} — designed, not built yet]
      </p>
      <h1 className="mt-3 font-serif text-title font-normal text-ink">{title}</h1>
      <p lang="ar" className="mt-2 text-xl text-faint">
        {titleAr}
      </p>
      <p className="mt-5 text-[17px] leading-[1.7] text-body">{summary}</p>

      <div className="mt-8 rounded-card border border-line bg-card p-7">
        <h2 className="font-serif text-card text-ink">What goes here</h2>
        <ul className="mt-4 space-y-3">
          {spec.map((item) => (
            <li key={item} className="flex gap-3 text-[15px] leading-[1.6] text-body">
              <span aria-hidden className="text-line-strong">
                —
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <Link
        href="/"
        className="mt-8 inline-block rounded-full border border-line-button px-6 py-3 text-[15px] text-body no-underline transition-colors hover:border-accent hover:text-accent hover:no-underline"
      >
        ← Back home
      </Link>
    </div>
  );
}
