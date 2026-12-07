"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ShopPageClient from "@/components/ShopPageClient";

function ShopPageContent() {
  const searchParams = useSearchParams();
  const category = searchParams?.get("category") ?? "";
  const initialSearch = searchParams?.get("search") ?? "";
  return (
    <ShopPageClient
      key={`${category}:${initialSearch}`}
      category={category}
      initialSearch={initialSearch}
    />
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-white" />}>
      <ShopPageContent />
    </Suspense>
  );
}
