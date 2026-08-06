import { NextResponse } from "next/server";
import { getProducts } from "@/lib/products";

// Catalogue changes only when the baker edits it, so let the CDN hold it and
// revalidate in the background.
export const revalidate = 300;

export async function GET() {
  const products = await getProducts();
  return NextResponse.json({ products });
}
