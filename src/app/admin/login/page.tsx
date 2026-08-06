import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Only ever an in-app admin path, so a crafted ?next= can't redirect off-site.
 * typedRoutes can't verify a runtime string, hence the cast — the allow-list
 * above is what makes it safe, not the type.
 */
function safeNext(value: string | undefined): Route {
  if (!value) return "/admin";
  // "//evil.com" and "/\evil.com" are protocol-relative URLs, not local paths.
  if (value.startsWith("//") || value.startsWith("/\\")) return "/admin";
  if (!value.startsWith("/admin")) return "/admin";
  return value as Route;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  // Already signed in — no reason to show the form.
  if (await getAdmin()) redirect(safeNext(next));

  return (
    <div className="mx-auto max-w-[420px] px-11 pt-20 pb-24 max-md:px-5">
      <p className="text-xs uppercase tracking-[0.2em] text-sand">Internal</p>
      <h1 className="mt-2 mb-2 font-serif text-section font-normal text-ink">Bakery dashboard</h1>
      <p className="mb-7 text-base text-body">Sign in to see order requests.</p>

      <LoginForm next={safeNext(next)} />
    </div>
  );
}
