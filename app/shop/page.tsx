import ShopPageClient from "@/components/ShopPageClient";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string | string[];
    search?: string | string[];
  }>;
}) {
  const { category, search } = await searchParams;
  const selectedCategory = Array.isArray(category) ? category[0] : category;
  const initialSearch = Array.isArray(search) ? search[0] : search;

  return (
    <ShopPageClient
      key={`${selectedCategory ?? ""}:${initialSearch ?? ""}`}
      category={selectedCategory}
      initialSearch={initialSearch}
    />
  );
}
