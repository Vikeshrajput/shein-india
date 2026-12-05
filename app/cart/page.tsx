"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useCart } from "@/components/CartContext";

const formatPrice = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export default function CartPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const cart = useCart();
  const total = cart.items.reduce(
    (sum, item) => sum + item.product.offerPrice * item.quantity,
    0,
  );

  const proceedToCheckout = () => {
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent("/checkout")}`);
      return;
    }
    if (cart.syncError) return;
    router.push("/checkout");
  };

  if (!cart.isReady || isAuthLoading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-[#777]">Loading your bag...</p>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-8 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-[1240px]">
        <div className="flex flex-col gap-5 border-b border-[#e5e5e5] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#777]">
              SHEIN · Shopping bag
            </p>
            <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">
              My Bag <span className="text-base font-normal text-[#777]">({cart.items.length} items)</span>
            </h1>
          </div>
          <Link href="/shop" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
            <ArrowLeft className="h-4 w-4" />
            Continue shopping
          </Link>
        </div>

        {!cart.items.length ? (
          <section className="py-20 text-center">
            <ShoppingBag className="mx-auto h-12 w-12 text-[#aaa]" />
            <h2 className="mt-5 text-xl font-semibold">Your bag is empty</h2>
            <p className="mt-2 text-sm text-[#777]">Find something you love and add it to your bag.</p>
            <Link
              href="/shop"
              className="mt-6 inline-flex bg-black px-7 py-3 text-xs font-bold uppercase tracking-wide text-white"
            >
              Start shopping
            </Link>
          </section>
        ) : (
          <div className="grid gap-8 pt-7 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section aria-label="Items in your bag" className="divide-y divide-[#e5e5e5]">
              {cart.items.map((item) => {
                const itemKey = `${item.product.id}-${item.selectedSize}-${item.selectedColor}`;
                return (
                  <article key={itemKey} className="flex gap-4 py-5 first:pt-0 sm:gap-6">
                    <Link
                      href={`/product/${item.product.id}`}
                      className="relative h-36 w-28 shrink-0 bg-[#f7f7f7] sm:h-44 sm:w-36"
                    >
                      <Image
                        src={item.product.images[0]}
                        alt={item.product.name}
                        fill
                        sizes="(min-width: 640px) 144px, 112px"
                        className="object-cover"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/product/${item.product.id}`} className="line-clamp-2 text-sm font-medium hover:underline">
                            {item.product.name}
                          </Link>
                          <p className="mt-1 text-xs text-[#777]">{item.product.brand}</p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold">
                          {formatPrice(item.product.offerPrice * item.quantity)}
                        </p>
                      </div>
                      <p className="mt-3 text-xs text-[#666]">
                        Color: {item.selectedColor} <span className="mx-1">·</span> Size: {item.selectedSize}
                      </p>
                      <p className="mt-1 text-xs text-[#168758]">In stock</p>
                      <div className="mt-auto flex items-center justify-between pt-4">
                        <div className="flex h-9 items-center border border-[#ddd]">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.product.name}`}
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              cart.updateQuantity(
                                item.product.id,
                                item.selectedSize,
                                item.selectedColor,
                                item.quantity - 1,
                              )
                            }
                            className="h-full px-2 disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-7 text-center text-xs">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.product.name}`}
                            onClick={() =>
                              cart.updateQuantity(
                                item.product.id,
                                item.selectedSize,
                                item.selectedColor,
                                item.quantity + 1,
                              )
                            }
                            className="h-full px-2"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            cart.removeItem(item.product.id, item.selectedSize, item.selectedColor)
                          }
                          className="flex items-center gap-1 text-xs text-[#666] hover:text-black"
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="h-fit border border-[#e5e5e5] p-5 sm:p-7">
              <h2 className="text-lg font-semibold">Order summary</h2>
              <div className="mt-5 space-y-3 border-b border-[#e5e5e5] pb-5 text-sm">
                <div className="flex justify-between text-[#666]">
                  <span>Subtotal</span>
                  <span>{formatPrice(total)}</span>
                </div>
                <div className="flex justify-between text-[#666]">
                  <span>Shipping</span>
                  <span className="text-[#168758]">Free</span>
                </div>
              </div>
              <div className="mt-5 flex justify-between text-sm font-bold">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>

              {cart.syncError && (
                <div className="mt-4 text-xs text-[#a3484b]" role="alert">
                  <p>{cart.syncError}</p>
                  {user && (
                    <button
                      type="button"
                      onClick={cart.retrySync}
                      className="mt-2 font-semibold underline"
                    >
                      Retry bag sync
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={proceedToCheckout}
                disabled={
                  cart.isSyncing ||
                  (Boolean(user) && !cart.isServerReady) ||
                  !!cart.syncError ||
                  isAuthLoading
                }
                className="mt-6 h-12 w-full bg-black text-xs font-bold uppercase tracking-wide text-white hover:bg-[#333] disabled:cursor-wait disabled:opacity-60"
              >
                {cart.isSyncing || (user && !cart.isServerReady)
                  ? "Syncing bag..."
                  : user
                    ? "Proceed to checkout"
                    : "Log in to checkout"}
              </button>
              <p className="mt-3 text-center text-[11px] text-[#777]">
                Secure payment · Easy returns
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
