"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import LoginForm from "@/components/LoginForm";

function LoginPageContent() {
  const searchParams = useSearchParams();
  const redirect = searchParams?.get("redirect") ?? null;
  const returnTo =
    redirect?.startsWith("/") && !redirect.startsWith("//") ? redirect : "/";

  return <LoginForm returnTo={returnTo} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-[calc(100vh-86px)] bg-[#f7f7f7]" />}>
      <LoginPageContent />
    </Suspense>
  );
}
