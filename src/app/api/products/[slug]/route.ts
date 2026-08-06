import { NextResponse } from "next/server";
import { getProduct } from "@/lib/products";

export const revalidate = 300;

export async function GET(
  _request: Request,
  // Next 15 hands route params in as a promise.
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  return NextResponse.json({ product });
}
