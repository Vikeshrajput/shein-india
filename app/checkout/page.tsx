"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, LockKeyhole, ShieldCheck } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { useAuth } from "@/components/AuthContext";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

function CheckoutSteps() {
  return (
    <ol className="flex items-center justify-center gap-3 text-[10px] font-semibold uppercase tracking-[0.12em] sm:gap-8 sm:text-xs">
      {["Bag", "Delivery", "Payment"].map((step, index) => (
        <li key={step} className="flex items-center gap-3 sm:gap-8">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full ${
                index === 2 ? "bg-black text-white" : "border border-[#bbb] text-[#777]"
              }`}
            >
              {index === 2 ? <LockKeyhole className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span className={index === 2 ? "text-black" : "text-[#888]"}>{step}</span>
          </div>
          {index < 2 && <span className="text-[#bbb]">—</span>}
        </li>
      ))}
    </ol>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const cart = useCart();
  const { items, clearCart } = cart;
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [expiry, setExpiry] = useState("12/30");
  const [cvc, setCvc] = useState("123");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [orderId, setOrderId] = useState<number | null>(null);
  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.product.offerPrice * item.quantity, 0),
    [items],
  );

  useEffect(() => {
    if (!isAuthLoading && cart.isReady && !user) {
      router.replace(`/login?redirect=${encodeURIComponent("/checkout")}`);
    }
  }, [cart.isReady, isAuthLoading, router, user]);

  if (!orderId && (isAuthLoading || !cart.isReady || !user || !cart.isServerReady)) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center px-5 py-12">
        <p className="text-sm text-[#777]">
          {!user ? "Taking you to sign in..." : "Loading your secure checkout..."}
        </p>
      </main>
    );
  }

  if (!orderId && cart.syncError) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center px-5 py-12">
        <section className="max-w-md text-center">
          <h1 className="text-2xl font-semibold">We couldn&apos;t sync your bag</h1>
          <p className="mt-3 text-sm text-[#777]" role="alert">{cart.syncError}</p>
          <button
            type="button"
            onClick={cart.retrySync}
            className="mt-6 bg-black px-6 py-3 text-xs font-bold uppercase text-white"
          >
            Retry
          </button>
        </section>
      </main>
    );
  }

  if (!orderId && cart.items.length === 0) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center px-5 py-12">
        <section className="text-center">
          <h1 className="text-3xl font-semibold">Your bag is empty</h1>
          <Link href="/shop" className="mt-6 inline-block bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white">
            Explore the edit
          </Link>
        </section>
      </main>
    );
  }

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const token = localStorage.getItem("shein_token");
      if (!token) throw new Error("Please log in before checkout.");

      const intentResponse = await fetch(`${apiBaseUrl}/payments/intents`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount: total }),
      });
      const intent = await intentResponse.json();
      if (!intentResponse.ok) throw new Error(intent.error ?? "Could not start payment");

      const confirmationResponse = await fetch(`${apiBaseUrl}/payments/confirm`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          paymentId: intent.id,
          cardNumber,
          expiry,
          cvc,
          amount: total,
        }),
      });
      const result = await confirmationResponse.json();
      if (!confirmationResponse.ok) throw new Error(result.error ?? "Payment failed");

      clearCart();
      setOrderId(result.orderId);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Payment failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (orderId) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center bg-white px-5 py-12">
        <section className="w-full max-w-[520px] border border-[#e5e5e5] bg-white p-8 text-center sm:p-12">
          <CheckCircle2 className="mx-auto h-14 w-14 text-[#168758]" />
          <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.2em] text-[#777]">
            Payment confirmed
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Your order is in.</h1>
          <p className="mt-4 text-sm leading-6 text-[#666]">
            Order <strong>#{orderId}</strong> has been paid successfully. We&apos;ll send your delivery updates soon.
          </p>
          <Link
            href="/"
            className="mt-8 inline-block bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white"
          >
            Continue shopping
          </Link>
        </section>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="flex min-h-[calc(100vh-80px)] items-center justify-center px-5 py-12">
        <section className="text-center">
          <h1 className="text-3xl font-semibold">Your bag is empty</h1>
          <Link
            href="/shop"
            className="mt-6 inline-block bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white"
          >
            Explore the edit
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-80px)] bg-white px-4 py-8 sm:px-7 sm:py-10">
      <div className="mx-auto max-w-[1120px]">
        <div className="flex flex-col gap-6 border-b border-[#e5e5e5] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/cart" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
            <ArrowLeft className="h-4 w-4" />
            Back to bag
          </Link>
          <CheckoutSteps />
          <span className="hidden items-center gap-2 text-xs text-[#666] sm:flex">
            <LockKeyhole className="h-4 w-4" /> Secure checkout
          </span>
        </div>

        <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="border border-[#e5e5e5] p-5 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#777]">
                  Payment
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Payment details
                </h1>
              </div>
              <ShieldCheck className="h-6 w-6 text-[#168758]" />
            </div>
            <p className="mt-5 bg-[#f7f7f7] px-4 py-3 text-xs leading-5 text-[#555]">
              Demo payment mode. Use <strong>4242 4242 4242 4242</strong> for success or{" "}
              <strong>4000 0000 0000 0002</strong> to test a decline.
            </p>

            <form className="mt-7 space-y-5" onSubmit={submitPayment}>
              <label className="block text-xs font-semibold uppercase tracking-wide">
                Card number
                <input
                  required
                  value={cardNumber}
                  onChange={(event) => setCardNumber(event.target.value)}
                  inputMode="numeric"
                  autoComplete="cc-number"
                  className="mt-2 h-12 w-full border border-[#d7d7d7] px-3 text-sm font-normal outline-none focus:border-black"
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-xs font-semibold uppercase tracking-wide">
                  Expiry
                  <input
                    required
                    value={expiry}
                    onChange={(event) => setExpiry(event.target.value)}
                    autoComplete="cc-exp"
                    className="mt-2 h-12 w-full border border-[#d7d7d7] px-3 text-sm font-normal outline-none focus:border-black"
                  />
                </label>
                <label className="block text-xs font-semibold uppercase tracking-wide">
                  CVC
                  <input
                    required
                    value={cvc}
                    onChange={(event) => setCvc(event.target.value)}
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    className="mt-2 h-12 w-full border border-[#d7d7d7] px-3 text-sm font-normal outline-none focus:border-black"
                  />
                </label>
              </div>
              {error && <p className="text-sm text-[#a3484b]" role="alert">{error}</p>}
              <button
                type="submit"
                disabled={isSubmitting || cart.isSyncing}
                className="flex h-12 w-full items-center justify-center gap-2 bg-black text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-[#333] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {cart.isSyncing
                  ? "Syncing bag..."
                  : isSubmitting
                    ? "Authorizing..."
                    : `Pay ₹${total.toLocaleString("en-IN")}`}
              </button>
              <p className="text-center text-[11px] leading-5 text-[#888]">
                Your payment is processed securely. Card details are not stored.
              </p>
            </form>
          </section>

          <aside className="h-fit border border-[#e5e5e5] p-5 sm:p-7">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#777]">
              Order summary
            </p>
            <h2 className="mt-2 text-xl font-semibold">Your bag</h2>
            <div className="mt-6 space-y-4">
              {items.map((item) => (
                <div
                  key={`${item.product.id}-${item.selectedSize}-${item.selectedColor}`}
                  className="flex gap-3 border-b border-[#eee] pb-4"
                >
                  <div className="relative h-20 w-16 shrink-0">
                    <Image
                      src={item.product.images[0]}
                      alt={item.product.name}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="line-clamp-2 font-medium">{item.product.name}</p>
                    <p className="mt-1 text-xs text-[#888]">
                      {item.selectedSize} / {item.selectedColor} / Qty {item.quantity}
                    </p>
                    <p className="mt-2 font-semibold">
                      ₹{(item.product.offerPrice * item.quantity).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 space-y-3 border-b border-[#e5e5e5] pb-5 text-sm">
              <div className="flex justify-between text-[#666]">
                <span>Subtotal</span>
                <span>₹{total.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-[#666]">
                <span>Shipping</span>
                <span className="text-[#168758]">Free</span>
              </div>
            </div>
            <div className="mt-5 flex justify-between text-sm font-bold">
              <span>Total</span>
              <span>₹{total.toLocaleString("en-IN")}</span>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
