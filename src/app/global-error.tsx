"use client";

import { useEffect, useRef } from "react";

/**
 * Shown when a page can't be built at all. In practice that means the
 * database couldn't be reached: the outer layout of every page reads the
 * bakery's settings, so it fails before anything else can show an error.
 * (Failures further in, such as a save in the admin, are reported where they
 * happen: see admin/error.tsx.)
 *
 * It replaces the whole page, layout and stylesheet included, so it brings
 * its own <html> and plain inline styles in the site's colours.
 */
export default function GlobalError() {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#fffdfa", color: "#33291f", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 560, margin: "0 auto", padding: "80px 24px" }}>
          <h1
            ref={heading}
            tabIndex={-1}
            style={{ fontFamily: "Georgia, serif", fontSize: 36, fontWeight: 400, margin: "0 0 12px", outline: "none" }}
          >
            This page didn&rsquo;t load
          </h1>
          <p style={{ color: "#6d6055", fontSize: 16, lineHeight: 1.7, margin: "0 0 28px" }}>
            Something went wrong on our side, usually a brief problem that sorts itself out within a
            minute. Please try again.
          </p>
          {/* A full reload: the page failed on the server, so re-rendering what's here can't help. */}
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              background: "#e08a5a",
              color: "#2a2015",
              border: "none",
              borderRadius: 999,
              padding: "16px 32px",
              fontSize: 16,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
