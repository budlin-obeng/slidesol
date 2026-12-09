import { redirect } from "next/navigation";

function getSafeAdminNext(rawNext: string | undefined): string {
  if (!rawNext) return "/admin";
  const trimmed = rawNext.trim();
  if (
    (trimmed === "/admin" ||
      trimmed.startsWith("/admin/") ||
      trimmed.startsWith("/admin?")) &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\")
  ) {
    const pathnameOnly = trimmed.split(/[?#]/, 1)[0];
    if (
      pathnameOnly === "/admin/login" ||
      pathnameOnly.startsWith("/admin/login/")
    ) {
      return "/admin";
    }
    return trimmed;
  }
  return "/admin";
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = getSafeAdminNext(params?.next);
  redirect(`/sign-in?redirect_url=${encodeURIComponent(nextPath)}`);
}
