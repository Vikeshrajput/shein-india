import LoginForm from "@/components/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect } = await searchParams;
  const returnTo =
    redirect?.startsWith("/") && !redirect.startsWith("//") ? redirect : "/";

  return <LoginForm returnTo={returnTo} />;
}
