"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Headphones,
  Heart,
  Home,
  List,
  Search,
  ShoppingBag,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useCart } from "@/components/CartContext";

const navigation = {
  WOMEN: ["New In", "Dresses", "Tops & Shirts", "T-shirts", "Jewellery"],
  MEN: ["New In", "T-shirts", "Shirts", "Footwear"],
  TRENDING: ["Best Sellers", "New Arrivals", "Under ₹499", "Under ₹999"],
};

const slugify = (value: string) =>
  value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default function Navbar() {
  const { user, signOut } = useAuth();
  const { items } = useCart();
  const [showAppBanner, setShowAppBanner] = useState(true);
  const cartCount = items.reduce((total, item) => total + item.quantity, 0);
  const loginHref = user ? "/account" : "/login";

  return (
    <>
      {showAppBanner && (
        <div className="flex items-center justify-between gap-3 bg-[#f7eee7] px-4 py-2 text-xs sm:hidden">
          <span><strong>SHEIN INDIA</strong> · Discover your next look</span>
          <button
            type="button"
            aria-label="Dismiss promotion"
            onClick={() => setShowAppBanner(false)}
            className="px-2 text-lg leading-none"
          >
            ×
          </button>
        </div>
      )}

      <header className="sticky top-0 z-50 border-b border-[#e5e5e5] bg-white">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 sm:h-[76px] sm:px-7 lg:px-10">
          <Link href="/" className="shrink-0 text-[25px] font-black tracking-[0.18em] sm:text-[29px]">
            SHEIN
          </Link>

          <nav aria-label="Main navigation" className="hidden h-full items-center gap-1 md:flex">
            {(Object.keys(navigation) as (keyof typeof navigation)[]).map((section) => (
              <div key={section} className="group relative flex h-full items-center">
                <Link
                  href={`/shop?category=${section === "WOMEN" ? "women" : section === "MEN" ? "men" : ""}`}
                  className="flex h-full items-center px-3 text-xs font-semibold tracking-[0.08em] hover:text-[#777]"
                >
                  {section}
                </Link>
                <div className="invisible absolute left-0 top-full z-50 min-w-52 translate-y-1 border border-[#eee] bg-white p-3 opacity-0 shadow-lg transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                  {navigation[section].map((item) => (
                    <Link
                      key={item}
                      href={`/shop?category=${slugify(item)}`}
                      className="block px-3 py-2 text-xs text-[#555] hover:bg-[#f7f7f7] hover:text-black"
                    >
                      {item}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <form action="/shop" className="ml-auto hidden h-9 w-full max-w-[300px] overflow-hidden border border-[#bbb] lg:flex">
            <label htmlFor="desktop-search" className="sr-only">Search products</label>
            <input
              id="desktop-search"
              name="search"
              placeholder="Search SHEIN"
              className="min-w-0 flex-1 px-3 text-xs outline-none"
            />
            <button type="submit" aria-label="Search" className="flex w-10 items-center justify-center bg-black text-white">
              <Search className="h-4 w-4" />
            </button>
          </form>

          <div className="ml-auto flex shrink-0 items-center gap-4 lg:ml-0 lg:gap-5">
            <Link
              href={user ? "/account#saved" : "/login?redirect=%2Faccount"}
              aria-label="Wishlist"
              className="hidden sm:flex"
            >
              <Heart className="h-5 w-5" />
            </Link>
            <Link href="/cart" aria-label={`Shopping bag, ${cartCount} items`} className="relative">
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[9px] text-white">
                  {cartCount}
                </span>
              )}
            </Link>
            <Link href={loginHref} aria-label={user ? "My account" : "Log in"}>
              <UserRound className="h-5 w-5" />
            </Link>
            {user && (
              <button
                type="button"
                onClick={signOut}
                className="hidden text-[10px] font-semibold uppercase tracking-wide text-[#666] lg:block"
              >
                Sign out
              </button>
            )}
            <Link href="/account" aria-label="Customer support" className="hidden lg:block">
              <Headphones className="h-5 w-5" />
            </Link>
          </div>
        </div>

        <div className="border-t border-[#f0f0f0] px-4 pb-3 md:hidden">
          <form action="/shop" className="flex h-9 items-center border border-[#ddd]">
            <label htmlFor="mobile-search" className="sr-only">Search products</label>
            <input
              id="mobile-search"
              name="search"
              placeholder="Search products"
              className="min-w-0 flex-1 px-3 text-xs outline-none"
            />
            <button type="submit" aria-label="Search" className="px-3">
              <Search className="h-4 w-4" />
            </button>
          </form>
          <nav aria-label="Shop categories" className="mt-3 flex gap-5 overflow-x-auto whitespace-nowrap">
            {["New In", "Women", "Men", "Dresses", "Tops & Shirts", "Trending"].map((item) => (
              <Link
                key={item}
                href={`/shop?category=${slugify(item)}`}
                className="text-[11px] font-medium text-[#555]"
              >
                {item}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-[150] grid h-[62px] grid-cols-5 border-t border-neutral-200 bg-white pb-1 md:hidden"
      >
        {[
          [Home, "Home", "/"],
          [List, "Category", "/shop"],
          [Sparkles, "New", "/shop?category=new-in"],
          [ShoppingBag, "Bag", "/cart"],
          [UserRound, "Me", loginHref],
        ].map(([Icon, label, href]) => {
          const NavIcon = Icon;
          return (
            <Link
              href={String(href)}
              key={String(label)}
              className="flex flex-col items-center justify-center gap-1 text-[10px] text-neutral-700"
            >
              <NavIcon className="h-[19px] w-[19px]" />
              <span>{String(label)}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
