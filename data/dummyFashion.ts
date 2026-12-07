import type { Product } from "@/data/products";

const fashionCategories = [
  "mens-shirts",
  "mens-shoes",
  "tops",
  "womens-bags",
  "womens-dresses",
  "womens-jewellery",
  "womens-shoes",
] as const;
const rupeesPerDollar = 85;

interface DummyProduct {
  id: number;
  title: string;
  description: string;
  category: string;
  brand?: string;
  price: number;
  discountPercentage: number;
  thumbnail: string;
  images: string[];
}

interface DummyProductsResponse {
  products: DummyProduct[];
}

function isFashionProduct(product: DummyProduct) {
  return fashionCategories.includes(product.category as (typeof fashionCategories)[number]);
}

function toStoreProduct(product: DummyProduct): Product {
  const offerPrice = Math.round(product.price * rupeesPerDollar);
  const discount = Math.round(product.discountPercentage);
  const originalPrice =
    discount >= 100 ? offerPrice : Math.round(offerPrice / (1 - discount / 100));
  const normalizedTitle = product.title.toLowerCase();
  const knownColors = [
    "Black",
    "White",
    "Blue",
    "Green",
    "Yellow",
    "Red",
    "Pink",
    "Purple",
    "Brown",
    "Beige",
  ];
  const color =
    knownColors.find((candidate) => normalizedTitle.includes(candidate.toLowerCase())) ?? "Multi";
  const gender = product.category.startsWith("men") ? "Men" : "Women";

  const isFootwear = product.category.endsWith("-shoes");
  const isAccessory = product.category === "womens-bags" || product.category.endsWith("-jewellery");

  return {
    id: `dummy-${product.id}`,
    name: product.title,
    brand: product.brand ?? "SHEIN",
    price: originalPrice,
    originalPrice,
    offerPrice,
    discount,
    color,
    images: product.images.length ? product.images : [product.thumbnail],
    sizes: isFootwear
      ? ["6", "7", "8", "9", "10"]
      : isAccessory
        ? ["One Size"]
        : ["S", "M", "L", "XL"],
    category: product.category
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" "),
    gender,
    description: product.description,
  };
}

export async function fetchFashionProducts(signal?: AbortSignal): Promise<Product[]> {
  const resultSets = await Promise.all(
    fashionCategories.map(async (category) => {
      const response = await fetch(
        `https://dummyjson.com/products/category/${category}?limit=100`,
        { signal },
      );
      if (!response.ok) throw new Error("Unable to load the fashion catalog.");
      const result = (await response.json()) as DummyProductsResponse;
      if (!Array.isArray(result.products)) {
        throw new Error("The fashion catalog returned an invalid response.");
      }
      return result.products.filter(isFashionProduct).map(toStoreProduct);
    }),
  );
  return resultSets.flat();
}

export async function fetchDummyFashionProduct(productId: number): Promise<Product | null> {
  const response = await fetch(`https://dummyjson.com/products/${productId}`, {
    next: { revalidate: 3600 },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load the selected product.");
  const product = (await response.json()) as DummyProduct;
  return isFashionProduct(product) ? toStoreProduct(product) : null;
}
