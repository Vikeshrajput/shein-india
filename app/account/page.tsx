"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Heart, LogOut, Package, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useWishlist } from "@/components/WishlistContext";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

type OrderItem = {
  name: string;
  quantity: number;
  image_url: string;
  selected_size: string;
  selected_color: string;
};
type Order = {
  id: number;
  status: string;
  total: number;
  created_at: string;
  items: OrderItem[];
};
type Wish = { id: number; name: string; image_url: string; price: number };

export default function AccountPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading, signOut } = useAuth();
  const { savedProducts: locallySavedProducts } = useWishlist();
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlist, setWishlist] = useState<Wish[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const savedProducts = [
    ...wishlist.map((item) => ({
      key: `server-${item.id}`,
      name: item.name,
      imageUrl: item.image_url,
      price: item.price,
    })),
    ...locallySavedProducts
      .map((product) => ({
        key: `local-${product.id}`,
        name: product.name,
        imageUrl: product.images[0],
        price: product.offerPrice,
      })),
  ];

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent("/account")}`);
      return;
    }

    let active = true;
    const token = localStorage.getItem("shein_token");
    if (!token) {
      router.replace(`/login?redirect=${encodeURIComponent("/account")}`);
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    void Promise.all([
      fetch(`${apiBaseUrl}/orders`, { headers }),
      fetch(`${apiBaseUrl}/wishlist`, { headers }),
    ])
      .then(async ([orderResponse, wishlistResponse]) => {
        const [orderResult, wishlistResult] = await Promise.all([
          orderResponse.json(),
          wishlistResponse.json(),
        ]);
        if (orderResponse.status === 401 || wishlistResponse.status === 401) {
          signOut();
          router.replace(`/login?redirect=${encodeURIComponent("/account")}`);
          return;
        }
        if (!orderResponse.ok || !wishlistResponse.ok) {
          throw new Error("Unable to load your account details.");
        }
        if (!Array.isArray(orderResult) || !Array.isArray(wishlistResult)) {
          throw new Error("The account service returned an unexpected response.");
        }
        if (active) {
          setOrders(orderResult);
          setWishlist(wishlistResult);
          setError("");
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load your account right now.",
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthLoading, router, signOut, user]);

  if (isAuthLoading || isLoading || !user) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-[#777]">Loading your account...</p>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-80px)] bg-[#f7f7f7] px-4 py-9 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-col justify-between gap-5 border-b border-[#e1e1e1] pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777]">My SHEIN</p>
            <h1 className="mt-2 text-3xl font-semibold">Hi, {user.name.split(" ")[0]}.</h1>
            <p className="mt-2 text-sm text-[#777]">
              {user.mobile ? `+91 ${user.mobile}` : user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/");
            }}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#555]"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>

        {error && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[#e4c5c5] bg-white px-4 py-3 text-sm text-[#a3484b]" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => router.refresh()} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          <div className="bg-white p-5">
            <Package className="h-5 w-5" />
            <p className="mt-5 text-2xl font-semibold">{orders.length}</p>
            <p className="mt-1 text-[11px] uppercase tracking-widest text-[#777]">Orders</p>
          </div>
          <div className="bg-white p-5">
            <Heart className="h-5 w-5" />
            <p className="mt-5 text-2xl font-semibold">{savedProducts.length}</p>
            <p className="mt-1 text-[11px] uppercase tracking-widest text-[#777]">Saved pieces</p>
          </div>
          <div className="bg-white p-5">
            <ShieldCheck className="h-5 w-5" />
            <p className="mt-5 text-2xl font-semibold">Protected</p>
            <p className="mt-1 text-[11px] uppercase tracking-widest text-[#777]">Secure account</p>
          </div>
        </div>

        <section className="mt-7 bg-white p-5 sm:p-8">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777]">Purchase history</p>
              <h2 className="mt-2 text-xl font-semibold">Recent orders</h2>
            </div>
            <Link href="/shop" className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide underline underline-offset-4">
              Shop more <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="mt-6 space-y-4">
            {orders.map((order) => (
              <article key={order.id} className="flex flex-col justify-between gap-4 border-b border-[#eee] pb-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-semibold">Order #{order.id}</p>
                  <p className="mt-1 text-xs text-[#888]">
                    {new Date(`${order.created_at}Z`).toLocaleDateString("en-IN")} · {order.items.length} items
                  </p>
                  <div className="mt-2 space-y-1">
                    {order.items.map((item, index) => (
                      <p key={`${item.name}-${index}`} className="text-xs text-[#777]">
                        {item.name} · {item.selected_size || "One size"} · {item.selected_color || "Default"} × {item.quantity}
                      </p>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="bg-[#f1f1f1] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide">
                    {order.status}
                  </span>
                  <span className="font-semibold">₹{order.total.toLocaleString("en-IN")}</span>
                </div>
              </article>
            ))}
            {!orders.length && !error && (
              <p className="py-8 text-sm text-[#888]">Your completed orders will appear here.</p>
            )}
          </div>
        </section>

        <section id="saved" className="mt-6 bg-white p-5 sm:p-8">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#777]">Wishlist</p>
          <h2 className="mt-2 text-xl font-semibold">Saved for later</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {savedProducts.map((item) => (
              <article key={item.key}>
                <div className="relative aspect-[0.8] bg-[#f5f5f5]">
                  <Image src={item.imageUrl} alt={item.name} fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover" />
                </div>
                <p className="mt-2 line-clamp-2 text-xs font-medium">{item.name}</p>
                <p className="mt-1 text-xs text-[#666]">₹{item.price.toLocaleString("en-IN")}</p>
              </article>
            ))}
            {!savedProducts.length && (
              <p className="col-span-full text-sm text-[#888]">Save your favorite pieces to see them here.</p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
