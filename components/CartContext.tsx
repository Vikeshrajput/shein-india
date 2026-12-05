"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { products as catalogProducts, type Product } from "@/data/products";
import { useAuth } from "@/components/AuthContext";
import { readStorageSnapshot, subscribeToStorage, writeStorageSnapshot } from "@/components/localStorageStore";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export interface CartItem {
  product: Product;
  selectedColor: string;
  selectedSize: string;
  quantity: number;
}

interface RemoteCartItem {
  source_product_id: string | null;
  name: string;
  description: string;
  price: number;
  image_url: string;
  category_name: string;
  quantity: number;
  selected_size: string;
  selected_color: string;
}

interface CartContextType {
  items: CartItem[];
  isReady: boolean;
  isServerReady: boolean;
  isSyncing: boolean;
  syncError: string;
  addItem: (product: Product, color: string, size: string, quantity: number) => void;
  removeItem: (productId: string, size: string, color: string) => void;
  updateQuantity: (productId: string, size: string, color: string, quantity: number) => void;
  clearCart: () => void;
  retrySync: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<CartItem>;
  return (
    !!item.product &&
    typeof item.product.id === "string" &&
    typeof item.product.name === "string" &&
    Array.isArray(item.product.images) &&
    typeof item.selectedColor === "string" &&
    typeof item.selectedSize === "string" &&
    Number.isInteger(item.quantity) &&
    (item.quantity ?? 0) > 0
  );
}

function parseCartSnapshot(snapshot: string | null | undefined): CartItem[] | null {
  if (snapshot === undefined || snapshot === null) return [];
  try {
    const parsed: unknown = JSON.parse(snapshot);
    return Array.isArray(parsed) && parsed.every(isCartItem) ? parsed : null;
  } catch {
    return null;
  }
}

function fromRemoteItem(item: RemoteCartItem): CartItem | null {
  const product = catalogProducts.find((catalogItem) => catalogItem.id === item.source_product_id);
  if (product) {
    return {
      product,
      selectedColor: item.selected_color || product.color,
      selectedSize: item.selected_size || product.sizes[0] || "",
      quantity: item.quantity,
    };
  }
  if (!item.source_product_id) return null;

  const fallbackProduct: Product = {
    id: item.source_product_id,
    name: item.name,
    brand: "Shein",
    price: item.price,
    originalPrice: item.price,
    offerPrice: item.price,
    discount: 0,
    color: item.selected_color,
    images: [item.image_url],
    sizes: item.selected_size ? [item.selected_size] : [],
    category: item.category_name,
    gender: "Women",
    description: item.description,
  };
  return {
    product: fallbackProduct,
    selectedColor: item.selected_color,
    selectedSize: item.selected_size,
    quantity: item.quantity,
  };
}

function mergeCartItems(remoteItems: CartItem[], localItems: CartItem[]) {
  const merged = new Map<string, CartItem>();
  const keyFor = (item: CartItem) =>
    `${item.product.id}:${item.selectedSize}:${item.selectedColor}`;
  for (const item of remoteItems) merged.set(keyFor(item), item);
  for (const item of localItems) merged.set(keyFor(item), item);
  return [...merged.values()];
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const cartSnapshot = useSyncExternalStore(
    (callback) => subscribeToStorage("shein_cart", callback),
    () => readStorageSnapshot("shein_cart"),
    () => undefined,
  );
  const parsedItems = useMemo(() => parseCartSnapshot(cartSnapshot), [cartSnapshot]);
  const items = useMemo(() => parsedItems ?? [], [parsedItems]);
  const isReady = cartSnapshot !== undefined;
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [retryVersion, setRetryVersion] = useState(0);
  const [initializedUserId, setInitializedUserId] = useState<number | null>(null);
  const itemsRef = useRef<CartItem[]>([]);
  const attemptedUserId = useRef<number | null>(null);
  const pendingRequests = useRef(0);
  const syncQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    if (cartSnapshot && parsedItems === null) {
      console.error("Could not read the saved shopping bag. Removing invalid data.");
      writeStorageSnapshot("shein_cart", null);
    }
  }, [cartSnapshot, parsedItems]);

  const beginRequest = useCallback(() => {
    pendingRequests.current += 1;
    setIsSyncing(true);
  }, []);

  const finishRequest = useCallback(() => {
    pendingRequests.current = Math.max(0, pendingRequests.current - 1);
    setIsSyncing(pendingRequests.current > 0);
  }, []);

  useEffect(() => {
    if (!isReady || isAuthLoading) return;
    if (!user) {
      attemptedUserId.current = null;
      return;
    }
    if (attemptedUserId.current === user.id || initializedUserId === user.id) return;

    attemptedUserId.current = user.id;
    const token = readStorageSnapshot("shein_token");
    if (!token || token === undefined) return;
    let active = true;
    let requestStarted = false;

    void Promise.resolve()
      .then(() => {
        if (!active) return null;
        beginRequest();
        requestStarted = true;
        return fetch(`${apiBaseUrl}/cart`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      })
      .then(async (response) => {
        if (!active || !response) return;
        const result: unknown = await response.json();
        if (!response.ok || !Array.isArray(result)) {
          const errorMessage =
            result && typeof result === "object" && "error" in result
              ? String(result.error)
              : "Could not load your saved bag.";
          throw new Error(errorMessage);
        }
        const remoteItems = result
          .map((item) => fromRemoteItem(item as RemoteCartItem))
          .filter((item): item is CartItem => item !== null);
        const mergedItems = mergeCartItems(remoteItems, itemsRef.current);
        setInitializedUserId(user.id);
        itemsRef.current = mergedItems;
        writeStorageSnapshot("shein_cart", JSON.stringify(mergedItems));
        setSyncError("");
      })
      .catch((requestError: unknown) => {
        if (active) {
          setSyncError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load your saved bag.",
          );
        }
      })
      .finally(() => {
        if (requestStarted) finishRequest();
      });

    return () => {
      active = false;
    };
  }, [beginRequest, finishRequest, initializedUserId, isAuthLoading, isReady, retryVersion, user]);

  useEffect(() => {
    if (
      !isReady ||
      isAuthLoading ||
      !user ||
      initializedUserId !== user.id
    ) {
      return;
    }

    const token = readStorageSnapshot("shein_token");
    if (!token || token === undefined) return;
    const snapshot = items.map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      price: item.product.offerPrice,
      imageUrl: item.product.images[0],
      gender: item.product.gender,
      quantity: item.quantity,
      size: item.selectedSize,
      color: item.selectedColor,
    }));
    const request = syncQueue.current
      .catch(() => undefined)
      .then(async () => {
        beginRequest();
        setSyncError("");
        const response = await fetch(`${apiBaseUrl}/cart/sync`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ items: snapshot }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not save your bag.");
      })
      .catch((requestError: unknown) => {
        setSyncError(
          requestError instanceof Error
            ? requestError.message
            : "Could not save your bag.",
        );
      })
      .finally(finishRequest);
    syncQueue.current = request;
  }, [beginRequest, finishRequest, initializedUserId, isAuthLoading, isReady, items, user]);

  const updateItems = useCallback((update: (current: CartItem[]) => CartItem[]) => {
    const next = update(itemsRef.current);
    itemsRef.current = next;
    writeStorageSnapshot("shein_cart", JSON.stringify(next));
  }, []);

  const addItem = useCallback(
    (product: Product, color: string, size: string, quantity: number) => {
      updateItems((current) => {
        const existing = current.find(
          (item) =>
            item.product.id === product.id &&
            item.selectedSize === size &&
            item.selectedColor === color,
        );
        if (existing) {
          return current.map((item) =>
            item === existing ? { ...item, quantity: item.quantity + quantity } : item,
          );
        }
        return [...current, { product, selectedColor: color, selectedSize: size, quantity }];
      });
    },
    [updateItems],
  );

  const removeItem = useCallback(
    (productId: string, size: string, color: string) => {
      updateItems((current) =>
        current.filter(
          (item) =>
            !(item.product.id === productId && item.selectedSize === size && item.selectedColor === color),
        ),
      );
    },
    [updateItems],
  );

  const updateQuantity = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      updateItems((current) =>
        current.map((item) =>
          item.product.id === productId && item.selectedSize === size && item.selectedColor === color
            ? { ...item, quantity: Math.max(1, quantity) }
            : item,
        ),
      );
    },
    [updateItems],
  );

  const clearCart = useCallback(() => {
    updateItems(() => []);
  }, [updateItems]);

  const retrySync = useCallback(() => {
    attemptedUserId.current = null;
    setInitializedUserId(null);
    setSyncError("");
    setRetryVersion((version) => version + 1);
  }, []);

  return (
    <CartContext.Provider
      value={{
        items,
        isReady,
        isServerReady: !user || initializedUserId === user.id,
        isSyncing,
        syncError,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        retrySync,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider");
  return context;
}
