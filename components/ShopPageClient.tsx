"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import { products, type Product } from "@/data/products";
import ProductCard from "@/components/ProductCard";
import { fetchFashionProducts } from "@/data/dummyFashion";

const priceRanges = [
  { label: "Under ₹500", min: 0, max: 500 },
  { label: "₹500 – ₹1,000", min: 500, max: 1000 },
  { label: "₹1,000 – ₹1,500", min: 1000, max: 1500 },
  { label: "₹1,500 and above", min: 1500, max: Infinity },
];

function titleFromSlug(value: string) {
  return value
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function FilterSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);

  return (
    <section className="border-b border-[#e5e5e5] py-4">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left text-sm font-semibold"
      >
        {title}
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && <div className="mt-4 space-y-3">{children}</div>}
    </section>
  );
}

export default function ShopPageClient({
  category = "",
  initialSearch = "",
}: {
  category?: string;
  initialSearch?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState("recommended");
  const [selectedGenders, setSelectedGenders] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedPriceRanges, setSelectedPriceRanges] = useState<string[]>([]);
  const [selectedDiscounts, setSelectedDiscounts] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState(20000);
  const [catalog, setCatalog] = useState<Product[]>(products);
  const [catalogMessage, setCatalogMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    fetchFashionProducts(controller.signal)
      .then((remoteProducts) => {
        if (remoteProducts.length === 0) {
          throw new Error("The fashion catalog returned no products.");
        }
        setCatalog(remoteProducts);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCatalog(products);
          setCatalogMessage("Live catalog unavailable. Showing our saved fashion collection.");
        }
      });

    return () => controller.abort();
  }, []);

  const toggle = (
    value: string,
    current: string[],
    setCurrent: (next: string[]) => void,
  ) => {
    setCurrent(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const categories = useMemo(
    () => [...new Set(catalog.map((product) => product.category))].sort(),
    [catalog],
  );
  const genders = useMemo(
    () => [...new Set(catalog.map((product) => product.gender))].sort(),
    [catalog],
  );
  const colors = useMemo(
    () => [...new Set(catalog.map((product) => product.color))].sort(),
    [catalog],
  );
  const sizes = useMemo(
    () => [...new Set(catalog.flatMap((product) => product.sizes))].sort(),
    [catalog],
  );
  const brands = useMemo(
    () => [...new Set(catalog.map((product) => product.brand))].sort(),
    [catalog],
  );

  const filteredProducts = useMemo(() => {
    const collection = category.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const query = search.trim().toLowerCase();

    const matching = catalog.filter((product) => {
      const normalizedProduct = [product.category, product.name, product.gender]
        .join(" ")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "");
      const collectionMatch =
        !collection ||
        (collection === "women" && product.gender.toLowerCase() === "women") ||
        (collection === "men" && product.gender.toLowerCase() === "men") ||
        ["newin", "trending", "bestsellers", "newarrivals", "viral"].includes(collection) ||
        (collection === "under499" && product.offerPrice < 500) ||
        (collection === "under999" && product.offerPrice < 1000) ||
        (collection === "topsandshirts" &&
          /(tops|shirts?|blouses?)/.test(normalizedProduct)) ||
        (collection === "tshirts" && /(tshirts?|shirts?)/.test(normalizedProduct)) ||
        (collection === "footwear" && normalizedProduct.includes("shoes")) ||
        (collection === "accessories" &&
          /(bags|jewellery)/.test(normalizedProduct)) ||
        normalizedProduct.includes(collection);

      const searchMatch =
        !query ||
        [product.name, product.brand, product.category, product.color]
          .join(" ")
          .toLowerCase()
          .includes(query);
      const priceRangeMatch =
        selectedPriceRanges.length === 0 ||
        selectedPriceRanges.some((label) => {
          const range = priceRanges.find((item) => item.label === label);
          return range && product.offerPrice >= range.min && product.offerPrice < range.max;
        });

      return (
        collectionMatch &&
        searchMatch &&
        (selectedGenders.length === 0 || selectedGenders.includes(product.gender)) &&
        (selectedCategories.length === 0 || selectedCategories.includes(product.category)) &&
        (selectedBrands.length === 0 || selectedBrands.includes(product.brand)) &&
        (selectedColors.length === 0 || selectedColors.includes(product.color)) &&
        (selectedSizes.length === 0 ||
          selectedSizes.some((size) => product.sizes.includes(size))) &&
        (selectedDiscounts.length === 0 ||
          selectedDiscounts.some((discount) => product.discount >= Number(discount))) &&
        product.offerPrice <= maxPrice &&
        priceRangeMatch
      );
    });

    if (sort === "price-low") matching.sort((a, b) => a.offerPrice - b.offerPrice);
    if (sort === "price-high") matching.sort((a, b) => b.offerPrice - a.offerPrice);
    if (sort === "discount") matching.sort((a, b) => b.discount - a.discount);
    return matching;
  }, [
    category,
    maxPrice,
    search,
    selectedCategories,
    selectedColors,
    selectedDiscounts,
    selectedGenders,
    selectedBrands,
    selectedPriceRanges,
    selectedSizes,
    sort,
    catalog,
  ]);

  const title = category ? titleFromSlug(category) : "Women’s Fashion";

  return (
    <main className="min-h-screen bg-white text-[#222]">
      <div className="mx-auto max-w-[1510px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
        <p className="text-xs text-[#547184]">
          <Link href="/" className="hover:underline">Home</Link>
          <span className="mx-2">/</span>
          {title}
        </p>

        <header className="py-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777]">
            SHEIN · New season
          </p>
          <h1 className="mt-2 text-3xl font-medium sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-[#777]">Discover styles made for every day.</p>
        </header>

        <div className="grid gap-7 md:grid-cols-[210px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside aria-label="Product filters">
            <div className="mb-2 flex items-center justify-between border-b border-[#ddd] pb-4">
              <h2 className="text-lg font-semibold">Filter</h2>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSort("recommended");
                  setSelectedGenders([]);
                  setSelectedCategories([]);
                  setSelectedBrands([]);
                  setSelectedColors([]);
                  setSelectedSizes([]);
                  setSelectedPriceRanges([]);
                  setSelectedDiscounts([]);
                  setMaxPrice(20000);
                }}
                className="text-[11px] font-semibold uppercase tracking-wide text-[#547184] hover:underline"
              >
                Clear
              </button>
            </div>

            <FilterSection title="Gender">
              {genders.map((gender) => (
                <label key={gender} className="flex items-center gap-2 text-sm text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedGenders.includes(gender)}
                    onChange={() => toggle(gender, selectedGenders, setSelectedGenders)}
                    className="accent-black"
                  />
                  {gender}
                </label>
              ))}
            </FilterSection>

            <FilterSection title="Category">
              {categories.map((item) => (
                <label key={item} className="flex items-center gap-2 text-sm text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(item)}
                    onChange={() => toggle(item, selectedCategories, setSelectedCategories)}
                    className="accent-black"
                  />
                  {item}
                </label>
              ))}
            </FilterSection>

            <FilterSection title="Price">
              <label className="block text-xs text-[#555]">
                Up to ₹{maxPrice.toLocaleString("en-IN")}
                <input
                  type="range"
                  min="0"
                  max="20000"
                  step="100"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(Number(event.target.value))}
                  className="mt-3 w-full accent-black"
                />
              </label>
              {priceRanges.map((range) => (
                <label key={range.label} className="flex items-center gap-2 text-xs text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedPriceRanges.includes(range.label)}
                    onChange={() =>
                      toggle(range.label, selectedPriceRanges, setSelectedPriceRanges)
                    }
                    className="accent-black"
                  />
                  {range.label}
                </label>
              ))}
            </FilterSection>

            <FilterSection title="Brand">
              {brands.map((brand) => (
                <label key={brand} className="flex items-center gap-2 text-sm text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedBrands.includes(brand)}
                    onChange={() => toggle(brand, selectedBrands, setSelectedBrands)}
                    className="accent-black"
                  />
                  {brand}
                </label>
              ))}
            </FilterSection>

            <FilterSection title="Color">
              {colors.map((color) => (
                <label key={color} className="flex items-center gap-2 text-sm text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedColors.includes(color)}
                    onChange={() => toggle(color, selectedColors, setSelectedColors)}
                    className="accent-black"
                  />
                  {color}
                </label>
              ))}
            </FilterSection>

            <FilterSection title="Size">
              <div className="flex flex-wrap gap-2">
                {sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={selectedSizes.includes(size)}
                    onClick={() => toggle(size, selectedSizes, setSelectedSizes)}
                    className={`min-w-10 border px-2 py-1 text-xs ${
                      selectedSizes.includes(size)
                        ? "border-black bg-black text-white"
                        : "border-[#ddd] hover:border-black"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </FilterSection>

            <FilterSection title="Discount">
              {["20", "25", "30"].map((discount) => (
                <label key={discount} className="flex items-center gap-2 text-sm text-[#555]">
                  <input
                    type="checkbox"
                    checked={selectedDiscounts.includes(discount)}
                    onChange={() => toggle(discount, selectedDiscounts, setSelectedDiscounts)}
                    className="accent-black"
                  />
                  {discount}% and above
                </label>
              ))}
            </FilterSection>
          </aside>

          <section className="min-w-0">
            {catalogMessage && (
              <p role="status" className="mb-3 text-xs text-[#8a5a00]">
                {catalogMessage}
              </p>
            )}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y border-[#e5e5e5] bg-[#fafafa] px-3 py-3">
              <p className="text-sm font-semibold">{filteredProducts.length} Items Found</p>
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="shop-search" className="sr-only">Search this category</label>
                <input
                  id="shop-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search this category"
                  className="h-9 w-44 border border-[#ddd] bg-white px-2 text-xs outline-none focus:border-black sm:w-56"
                />
                <label htmlFor="shop-sort" className="text-[11px] uppercase tracking-wide text-[#666]">
                  Sort by
                </label>
                <select
                  id="shop-sort"
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  className="h-9 border border-[#bbb] bg-white px-2 text-xs"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                  <option value="discount">Biggest Discount</option>
                </select>
              </div>
            </div>

            {filteredProducts.length ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="py-20 text-center">
                <h2 className="text-lg font-semibold">No products found</h2>
                <p className="mt-2 text-sm text-[#777]">
                  Try changing your search or filters.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
