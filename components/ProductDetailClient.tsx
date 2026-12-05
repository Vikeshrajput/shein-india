"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Heart, ShieldCheck, Truck } from "lucide-react";
import type { Product } from "@/data/products";
import { products } from "@/data/products";
import { useCart } from "@/components/CartContext";
import ProductCard from "@/components/ProductCard";
import { useWishlist } from "@/components/WishlistContext";

const colorSwatches: Record<string, string> = {
  Yellow: "#fff4a3",
  Blue: "#add8e6",
  Green: "#90ee90",
  Beige: "#f5deb3",
  Purple: "#dda0dd",
  "Navy Blue": "#000080",
  White: "#fff",
  Coral: "#ff7f50",
  Multi: "#ffb6c1",
  Khaki: "#f0e68c",
  Black: "#000",
  Rose: "#ff007f",
  "Red & White": "#ff0000",
  "Mint Green": "#98ff98",
  Peach: "#ffdab9",
  "Light Blue": "#add8e6",
  Leopard: "#d4a574",
};

export default function ProductDetailClient({ product }: { product: Product }) {
  const { addItem } = useCart();
  const { productIds, toggleProduct } = useWishlist();
  const isWishlisted = productIds.includes(product.id);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [addedToBag, setAddedToBag] = useState(false);

  const addToBag = () => {
    if (!selectedSize) return;
    addItem(product, product.color, selectedSize, quantity);
    setAddedToBag(true);
  };

  const recommendations = products
    .filter((item) => item.category === product.category && item.id !== product.id)
    .slice(0, 4);
  const genderSlug = product.gender.toLowerCase();
  const categorySlug = product.category.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <main className="min-h-screen bg-white text-[#222]">
      <div className="mx-auto max-w-[1440px] px-4 pb-14 pt-5 sm:px-7 lg:px-10">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs text-[#777]">
          <Link href="/" className="hover:underline">Home</Link>
          <span className="mx-2">/</span>
          <Link href={`/shop?category=${genderSlug}`} className="hover:underline">{product.gender}</Link>
          <span className="mx-2">/</span>
          <Link href={`/shop?category=${categorySlug}`} className="hover:underline">{product.category}</Link>
          <span className="mx-2">/</span>
          <span className="text-[#333]">{product.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)] lg:gap-12">
          <section aria-label="Product images" className="grid grid-cols-[58px_minmax(0,1fr)] gap-3 sm:grid-cols-[70px_minmax(0,1fr)] sm:gap-4">
            <div className="flex flex-col gap-2">
              {product.images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  aria-label={`View product image ${index + 1}`}
                  aria-pressed={selectedImage === index}
                  onClick={() => setSelectedImage(index)}
                  className={`relative aspect-[0.78] overflow-hidden border ${
                    selectedImage === index ? "border-black" : "border-[#ddd]"
                  }`}
                >
                  <Image src={image} alt="" fill sizes="70px" className="object-cover" />
                </button>
              ))}
            </div>
            <div className="relative aspect-[0.78] overflow-hidden bg-[#f7f7f7]">
              <Image
                src={product.images[selectedImage]}
                alt={product.name}
                fill
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
              <button
                type="button"
                aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                aria-pressed={isWishlisted}
                onClick={() => toggleProduct(product)}
                className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm"
              >
                <Heart className={`h-5 w-5 ${isWishlisted ? "fill-black" : ""}`} />
              </button>
            </div>
          </section>

          <section className="lg:sticky lg:top-28 lg:h-fit">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#777]">
              {product.brand}
            </p>
            <h1 className="mt-2 text-xl font-medium leading-7 sm:text-2xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-semibold">₹{product.offerPrice.toLocaleString("en-IN")}</span>
              <span className="text-sm text-[#888] line-through">
                ₹{product.originalPrice.toLocaleString("en-IN")}
              </span>
              <span className="text-sm font-medium text-[#168758]">
                ({product.discount}% off)
              </span>
            </div>
            <p className="mt-1 text-xs text-[#777]">Inclusive of all taxes</p>

            <div className="mt-7 border-t border-[#e5e5e5] pt-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Color</h2>
                <span className="text-sm text-[#555]">{product.color}</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span
                  aria-label={product.color}
                  title={product.color}
                  className="h-8 w-8 rounded-full border-2 border-black p-1"
                >
                  <span
                    className="block h-full w-full rounded-full"
                    style={{ backgroundColor: colorSwatches[product.color] ?? "#ccc" }}
                  />
                </span>
              </div>
            </div>

            <div className="mt-6 border-t border-[#e5e5e5] pt-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Select size</h2>
                <button type="button" className="text-xs underline underline-offset-2">
                  Size guide
                </button>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={selectedSize === size}
                    onClick={() => {
                      setSelectedSize(size);
                      setAddedToBag(false);
                    }}
                    className={`h-11 border text-sm ${
                      selectedSize === size
                        ? "border-black bg-black text-white"
                        : "border-[#d7d7d7] hover:border-black"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
              {!selectedSize && (
                <p className="mt-2 text-xs text-[#777]">Select a size to add this item to your bag.</p>
              )}
            </div>

            <div className="mt-6 flex items-center gap-3">
              <label htmlFor="product-quantity" className="text-sm font-medium">Qty</label>
              <select
                id="product-quantity"
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
                className="h-11 border border-[#d7d7d7] bg-white px-3 text-sm"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
              <span className="text-xs text-[#777]">In stock</span>
            </div>

            <button
              type="button"
              onClick={addToBag}
              disabled={!selectedSize}
              className="mt-5 h-12 w-full bg-black text-sm font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#333] disabled:cursor-not-allowed disabled:bg-[#aaa]"
            >
              Add to bag
            </button>
            {addedToBag && (
              <div role="status" className="mt-3 flex items-center justify-between bg-[#f5f5f5] px-4 py-3 text-sm">
                <span>Added to your bag.</span>
                <Link href="/cart" className="font-semibold underline underline-offset-2">View bag</Link>
              </div>
            )}

            <div className="mt-6 border-y border-[#e5e5e5] py-4">
              <h2 className="text-sm font-semibold">Product details</h2>
              <p className="mt-2 text-sm leading-6 text-[#666]">{product.description}.</p>
              <p className="mt-3 text-xs leading-5 text-[#777]">
                Color: {product.color} · Sizes: {product.sizes.join(", ")}
              </p>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              <div className="flex gap-3">
                <Truck className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-medium">Delivery information</p>
                  <p className="mt-1 text-xs leading-5 text-[#777]">
                    Delivery options and estimated dates are shown at checkout.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-medium">Easy returns</p>
                  <p className="mt-1 text-xs leading-5 text-[#777]">
                    See our return policy before placing your order.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {recommendations.length > 0 && (
          <section className="mt-16 border-t border-[#e5e5e5] pt-8">
            <h2 className="mb-6 text-xl font-medium">You may also like</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
              {recommendations.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
