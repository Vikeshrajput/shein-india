import { notFound } from "next/navigation";
import { products } from "@/data/products";
import { fetchDummyFashionProduct, fetchFashionProducts } from "@/data/dummyFashion";
import ProductDetailClient from "@/components/ProductDetailClient";

export const dynamicParams = process.env.GITHUB_PAGES !== "true";

export async function generateStaticParams() {
  if (process.env.GITHUB_PAGES !== "true") return [];
  const remoteProducts = await fetchFashionProducts();
  return [...products, ...remoteProducts].map(({ id }) => ({ slug: id }));
}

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
