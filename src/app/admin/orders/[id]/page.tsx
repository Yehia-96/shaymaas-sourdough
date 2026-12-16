import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEgyptianMobile } from "@/lib/phone";
import { formatEgp, formatWantedDate, orderReference, SIZE_LABEL } from "@/lib/format";
import { orderWhatsappMessage, whatsappLink } from "@/lib/whatsapp";
import { withDefaults } from "@/lib/message-templates";
import { getSettings } from "@/lib/settings";
import { SLICING_ENABLED } from "@/lib/features";
import { setOrderStatus } from "../../actions";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "Order",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Order detail — where Shaymaa actually works an order.
 *
 * The dashboard queue masks phone numbers; this is the one place an order's
 * full number appears, and the reason to come here: the WhatsApp button opens
 * the conversation with the confirmation already written.
 */

/** Buttons offered per status, mirroring the transitions the action allows. */
const NEXT_ACTIONS: Record<string, { status: string; label: string; primary?: boolean }[]> = {
  new: [
    { status: "confirmed", label: "Confirm order", primary: true },
    { status: "cancelled", label: "Cancel" },
  ],
  confirmed: [
    { status: "baked", label: "Mark baked", primary: true },
    { status: "cancelled", label: "Cancel" },
  ],
  baked: [
    { status: "collected", label: "Mark collected", primary: true },
    { status: "cancelled", label: "Cancel" },
  ],
  collected: [],
  cancelled: [],
};

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();

  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      wantedDate: true,
      slicing: true,
      notes: true,
      status: true,
      locale: true,
      breadTotalEgp: true,
      totalEgp: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          quantity: true,
          unitPriceEgp: true,
          lineTotalEgp: true,
          variant: {
            select: {
              size: true,
              product: {
                select: {
                  nameEn: true,
                  nameAr: true,
                  slug: true,
                  images: { where: { isPrimary: true }, select: { url: true }, take: 1 },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!order) notFound();

  const settings = await getSettings();
  const payment = {
    walletNumber: settings.walletNumber,
    instapayHandle: settings.instapayHandle,
    instapayLink: settings.instapayLink,
  };
  const paymentUnset = Object.values(payment).every((value) => !value.trim());

  const message = orderWhatsappMessage(order, payment, withDefaults(settings.messageTemplates));
  const loafCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const actions = NEXT_ACTIONS[order.status] ?? [];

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

        <div className="mx-auto max-w-[860px]">
          <div className="flex items-end justify-between gap-4 max-sm:flex-col max-sm:items-start">
            <div>
              <p className="font-mono text-sm text-muted">{orderReference(order.orderNumber)}</p>
              <h1 className="mt-2 font-serif text-[42px] font-normal text-ink">
                {order.customerName}
              </h1>
            </div>
            <span className="rounded-full bg-panel px-[14px] py-[7px] text-[13px] font-medium text-body capitalize">
              {order.status}
            </span>
          </div>

          {/* The reason this page exists. */}
          <section className="mt-6 rounded-admin border border-line bg-card p-6">
            <h2 className="font-serif text-[25px] text-ink">Confirm on WhatsApp</h2>
            <p className="mt-2 text-base leading-[1.7] text-body">
              Opens a chat with {order.customerName.split(" ")[0]} with the message below already
              written{order.locale === "ar" ? ", in Arabic because that's how they ordered" : ""}. You
              can edit it before sending — nothing is sent automatically.{" "}
              <Link href="/admin/settings/messages" className="text-accent underline underline-offset-2">
                Change the wording
              </Link>
            </p>

            {paymentUnset && order.status === "new" && (
              <p
                role="alert"
                className="mt-4 rounded-tile border border-accent/40 bg-status-new-bg p-4 text-[15px] leading-[1.6] text-status-new-fg"
              >
                <b className="font-medium">No payment details set.</b> The message asks for a transfer
                but can&rsquo;t say where to send it.{" "}
                <Link href="/admin/settings" className="underline">
                  Add a wallet number, InstaPay address or InstaPay link
                </Link>
                , or type them into WhatsApp before you send.
              </p>
            )}

            <pre className="mt-4 rounded-tile bg-panel p-4 font-sans text-[15px] leading-[1.7] whitespace-pre-wrap text-body">
              {message}
            </pre>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <a
                href={whatsappLink(order.customerPhone, message)}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-dark px-7 py-[14px] text-base font-medium text-page no-underline transition-colors hover:bg-dark-hover hover:no-underline"
              >
                Open WhatsApp
              </a>
              <span className="font-mono text-[15px] text-body">
                {formatEgyptianMobile(order.customerPhone)}
              </span>
            </div>
          </section>

          <section className="mt-[22px] rounded-admin border border-line bg-card p-6">
            <dl className="grid grid-cols-3 gap-5 max-sm:grid-cols-1">
              <div>
                <dt className="text-sm text-muted">Wanted</dt>
                <dd className="mt-1 text-[17px] text-ink">{formatWantedDate(order.wantedDate)}</dd>
              </div>
              {/* While the customer-facing choice is hidden every order is
                  `whole`, so showing the field would just be noise. Old orders
                  placed while it was live still hold their real value. */}
              {(SLICING_ENABLED || order.slicing === "sliced") && (
                <div>
                  <dt className="text-sm text-muted">Slicing</dt>
                  <dd className="mt-1 text-[17px] text-ink">
                    {order.slicing === "sliced" ? "Sliced" : "Whole loaves"}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-sm text-muted">Ordered in</dt>
                <dd className="mt-1 text-[17px] text-ink">
                  {order.locale === "ar" ? "Arabic" : "English"}
                </dd>
              </div>
            </dl>

            <div className="mt-6 border-t border-line-soft pt-5">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-4 border-b border-line-soft py-3 last:border-b-0"
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-panel">
                    {item.variant.product.images[0] && (
                      <Image
                        src={item.variant.product.images[0].url}
                        alt=""
                        fill
                        sizes="72px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="text-[17px] text-ink">
                      {item.quantity}× {item.variant.product.nameEn}
                    </p>
                    <p className="text-sm text-muted">
                      {SIZE_LABEL[item.variant.size].en} · {formatEgp(item.unitPriceEgp)} EGP each
                    </p>
                  </div>
                  <span className="text-[17px] font-medium tabular-nums text-ink">
                    {formatEgp(item.lineTotalEgp)}
                  </span>
                </div>
              ))}

              <div className="mt-4 flex justify-between text-base text-body">
                <span>Loaves</span>
                <span className="tabular-nums">{loafCount}</span>
              </div>
              <div className="mt-2 flex justify-between border-t-2 border-ink pt-3 text-xl font-medium text-ink">
                <span>Total</span>
                <span className="tabular-nums">{formatEgp(order.totalEgp)} EGP</span>
              </div>
            </div>

            {order.notes && (
              <div className="mt-6 border-t border-line-soft pt-5">
                <h2 className="text-sm text-muted">Notes for the baker</h2>
                <p className="mt-2 whitespace-pre-wrap text-base leading-[1.7] text-body">
                  {order.notes}
                </p>
              </div>
            )}
          </section>

          {actions.length > 0 && (
            <section className="mt-[22px] rounded-admin border border-line bg-card p-6">
              <h2 className="font-serif text-[25px] text-ink">Move it along</h2>
              <p className="mt-2 text-base text-body">
                Only change this once you&rsquo;ve agreed it with the customer.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {actions.map((action) => (
                  <form key={action.status} action={setOrderStatus}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="status" value={action.status} />
                    <button
                      type="submit"
                      className={
                        action.primary
                          ? "rounded-full bg-cta px-7 py-3 text-[15px] font-medium text-[#2a2015] transition-colors hover:bg-cta-hover"
                          : "rounded-full border border-line-strong px-7 py-3 text-[15px] text-body transition-colors hover:border-accent hover:text-accent"
                      }
                    >
                      {action.label}
                    </button>
                  </form>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
