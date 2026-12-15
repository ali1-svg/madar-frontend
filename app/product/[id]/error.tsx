"use client";

import { useParams } from "next/navigation";
import ProductPageClient from "./ProductPageClient";

// Preserve the existing client retry UI on a failed first product render.
export default function ProductError() {
  const { id } = useParams<{ id: string }>();
  return <ProductPageClient key={id} id={id} />;
}
