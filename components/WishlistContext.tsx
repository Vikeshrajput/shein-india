"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { products as catalogProducts, type Product } from "@/data/products";
import { readStorageSnapshot, subscribeToStorage, writeStorageSnapshot } from "@/components/localStorageStore";

interface WishlistContextValue {
  productIds: string[];
  savedProducts: Product[];
  isReady: boolean;
  toggleProduct: (product: Product) => void;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

interface ParsedWishlist {
  productIds: string[];
  savedProducts: Product[];
}

function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== "object") return false;
  const product = value as Partial<Product>;
  return (
    typeof product.id === "string" &&
    typeof product.name === "string" &&
    typeof product.brand === "string" &&
    typeof product.price === "number" &&
    typeof product.originalPrice === "number" &&
    typeof product.offerPrice === "number" &&
    typeof product.discount === "number" &&
    typeof product.color === "string" &&
    Array.isArray(product.images) &&
    product.images.every((image) => typeof image === "string") &&
    Array.isArray(product.sizes) &&
    product.sizes.every((size) => typeof size === "string") &&
    typeof product.category === "string" &&
    typeof product.gender === "string" &&
    typeof product.description === "string"
  );
}

function parseWishlist(snapshot: string | null | undefined): ParsedWishlist | null {
  if (snapshot === undefined || snapshot === null) {
    return { productIds: [], savedProducts: [] };
  }
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) {
      const productIds = [...new Set(parsed)];
      return {
        productIds,
        savedProducts: catalogProducts.filter((product) => productIds.includes(product.id)),
      };
    }
    if (Array.isArray(parsed) && parsed.every(isProduct)) {
      const savedProducts = parsed as Product[];
      return {
        productIds: [...new Set(savedProducts.map((product) => product.id))],
        savedProducts,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    (callback) => subscribeToStorage("shein_wishlist", callback),
    () => readStorageSnapshot("shein_wishlist"),
    () => undefined,
  );
  const parsedIds = useMemo(() => parseWishlist(snapshot), [snapshot]);
  const productIds = useMemo(() => parsedIds?.productIds ?? [], [parsedIds]);
  const savedProducts = useMemo(() => parsedIds?.savedProducts ?? [], [parsedIds]);
  const isReady = snapshot !== undefined;

  useEffect(() => {
    if (snapshot && parsedIds === null) {
      console.error("Could not read the saved wishlist. Removing invalid data.");
      writeStorageSnapshot("shein_wishlist", null);
    }
  }, [parsedIds, snapshot]);

  const toggleProduct = useCallback(
    (product: Product) => {
      const next = savedProducts.some((item) => item.id === product.id)
        ? savedProducts.filter((item) => item.id !== product.id)
        : [...savedProducts, product];
      writeStorageSnapshot("shein_wishlist", JSON.stringify(next));
    },
    [savedProducts],
  );

  return (
    <WishlistContext.Provider value={{ productIds, savedProducts, isReady, toggleProduct }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error("useWishlist must be used within a WishlistProvider");
  return context;
}
