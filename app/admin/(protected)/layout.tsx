import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  getSession,
  isClerkConfiguredServer,
  requireAdminSession,
} from "@/lib/auth";

function getSafeAdminRedirectTarget(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (
    (trimmed === "/admin" ||
      trimmed.startsWith("/admin/") ||
      trimmed.startsWith("/admin?")) &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\")
  ) {
    const pathnameOnly = trimmed.split(/[?#]/, 1)[0];
    if (
      pathnameOnly !== "/admin/login" &&
      !pathnameOnly.startsWith("/admin/login/")
    ) {
      return trimmed;
    }
  }
  return "/admin";
}

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const adminSession = await requireAdminSession();

  if (!adminSession) {
    const session = await getSession();
    if (session) {
      redirect("/account");
    }

    const headerList = await headers();
    const rawPathname = headerList.get("x-slidesol-pathname") || "";
    const safeTarget = getSafeAdminRedirectTarget(rawPathname);

    if (isClerkConfiguredServer()) {
      redirect(`/sign-in?redirect_url=${encodeURIComponent(safeTarget)}`);
    }

    redirect(`/admin/login?next=${encodeURIComponent(safeTarget)}`);
  }

  return <AdminShell>{children}</AdminShell>;
}
