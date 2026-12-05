import { notFound } from "next/navigation";
import { products } from "@/data/products";
import { fetchDummyFashionProduct } from "@/data/dummyFashion";
import ProductDetailClient from "@/components/ProductDetailClient";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let product = products.find((item) => item.id === slug);

  if (!product && slug.startsWith("dummy-")) {
    const remoteId = Number(slug.slice("dummy-".length));
    if (Number.isSafeInteger(remoteId) && remoteId > 0) {
      product = (await fetchDummyFashionProduct(remoteId)) ?? undefined;
    }
  }

  if (!product) notFound();

  return <ProductDetailClient product={product} />;
}
