import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { BackLink } from "@/components/admin/BackLink";
import { ProductForm } from "@/components/admin/ProductForm";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: "Add a loaf",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  await requireAdmin();

  return (
    <>
      <AdminNav current="products" />
      <div className="bg-admin px-11 pt-10 pb-16 max-md:px-5">
        <BackLink href="/admin/products">← All products</BackLink>

        <div className="mx-auto max-w-[860px]">
          <p className="text-xs uppercase tracking-[0.2em] text-sand">Products</p>
          <h1 className="mt-2 mb-2 font-serif text-[42px] font-normal text-ink">Add a loaf</h1>
          <p className="mb-7 max-w-[560px] text-base leading-[1.7] text-body">
            Start with the name and prices. You&rsquo;ll add photos on the next screen — the loaf
            stays hidden until you choose to show it.
          </p>

          <ProductForm
            values={{
              nameEn: "",
              nameAr: "",
              descriptionEn: "",
              descriptionAr: "",
              ingredientsEn: "",
              ingredientsAr: "",
              largePrice: null,
              miniPrice: null,
              largeOnSale: true,
              miniOnSale: true,
              isActive: false,
            }}
          />
        </div>
      </div>
    </>
  );
}
