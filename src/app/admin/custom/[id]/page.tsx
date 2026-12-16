import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEgyptianMobile } from "@/lib/phone";
import { formatWantedDate, formatEgp } from "@/lib/format";
import { CustomRequestActions } from "@/components/admin/QueueTable";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "Custom request",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Custom request detail — where the baker prices a request and replies.
 *
 * This is the one screen that shows a full phone number, so it's also the
 * WhatsApp jumping-off point.
 */
export default async function CustomRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();

  const { id } = await params;
  const request = await db.customRequest.findUnique({ where: { id } });
  if (!request) notFound();

  const waNumber = request.phone.replace(/\D/g, "");

  return (
    <>
      <AdminNav current="orders" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <Link
          href="/admin"
          className="mb-[22px] inline-flex items-center text-[15px] text-faint no-underline hover:text-accent hover:no-underline max-md:min-h-11"
        >
          ← Back to the dashboard
        </Link>

        <div className="mx-auto max-w-[760px]">
          <p className="font-mono text-sm text-muted">#{request.requestNumber}</p>
          <h1 className="mt-2 font-serif text-[42px] font-normal text-ink">{request.name}</h1>

          <div className="mt-6 rounded-admin border border-line bg-card p-6">
            <dl className="grid grid-cols-2 gap-5 max-sm:grid-cols-1">
              <div>
                <dt className="text-sm text-muted">WhatsApp</dt>
                <dd className="mt-1 font-mono text-[17px] text-ink">
                  <a
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent"
                  >
                    {formatEgyptianMobile(request.phone)}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Occasion</dt>
                <dd className="mt-1 text-[17px] text-ink capitalize">{request.occasion}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Date needed</dt>
                <dd className="mt-1 text-[17px] text-ink">{formatWantedDate(request.dateNeeded)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Status</dt>
                <dd className="mt-1 text-[17px] text-ink capitalize">
                  {request.status}
                  {request.quoteEgp !== null && ` · ${formatEgp(request.quoteEgp)} EGP`}
                </dd>
              </div>
            </dl>

            <div className="mt-6 border-t border-line-soft pt-5">
              <h2 className="text-sm text-muted">What they asked for</h2>
              <p className="mt-2 whitespace-pre-wrap text-base leading-[1.7] text-body">
                {request.message}
              </p>
            </div>
          </div>

          <div className="mt-[22px] rounded-admin border border-line bg-card p-6">
            <h2 className="font-serif text-[25px] text-ink">Price it</h2>
            <p className="mt-2 text-base text-body">
              Nothing is sent to the customer automatically — agree it on WhatsApp, then record the
              outcome here.
            </p>
            <CustomRequestActions requestId={request.id} quoteEgp={request.quoteEgp} />
          </div>
        </div>
      </div>
    </>
  );
}
