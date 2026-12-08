"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Eye, EyeOff } from "lucide-react";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

function getSafeAdminNext(rawNext: string | null): string {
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

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isProduction = process.env.NODE_ENV === "production";
  const clerkConfigured = isClerkConfiguredClient();
  const nextPath = getSafeAdminNext(searchParams.get("next"));
  const isUnauthorizedError = searchParams.get("error") === "unauthorized";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [seedNote, setSeedNote] = useState("");
  const [seeding, setSeeding] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        return;
      }
      if (data.user?.role !== "admin") {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        setError("This account does not have SLIDESOL admin permissions.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Could not reach authentication server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickSeed() {
    if (isProduction || seeding) return;
    setSeeding(true);
    setSeedNote("Seeding MongoDB...");
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSeedNote(data.error || "Seed failed. Verify database connection.");
      } else {
        setSeedNote(
          "Database initialized. Sign in with your configured admin email and password."
        );
      }
    } catch {
      setSeedNote("Unable to reach /api/seed.");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-alabaster p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-md rounded-[6px] border border-hairline bg-studio p-5 sm:p-8">
        <p className="font-serif text-xl tracking-[0.2em] uppercase text-espresso">
          SLIDESOL
        </p>
        <h1 className="mt-3 font-serif text-2xl font-normal text-espresso sm:text-3xl">
          Admin operations sign in
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          Manage slippers, Paystack orders, Speedaf/DHL tracking stages,
          inventory, and discounts.
        </p>

        {isUnauthorizedError && !error && (
          <div
            role="alert"
            className="mt-4 rounded-[4px] border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900"
          >
            Your current account does not have SLIDESOL admin permissions. Sign
            in with an authorized operations account to continue.
          </div>
        )}

        {clerkConfigured && (
          <div className="mt-6 space-y-3 border-b border-hairline pb-6">
            <Link
              href={`/sign-in?redirect_url=${encodeURIComponent(nextPath)}`}
              className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-espresso px-4 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 sm:h-10 ${FOCUS_RING}`}
            >
              <ShieldCheck size={16} strokeWidth={1.5} />
              <span>Sign in with Clerk</span>
            </Link>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Sign in with an authorized SLIDESOL operations account.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {clerkConfigured && (
            <p className="text-[11px] font-medium text-ink-muted">
              Or sign in with admin credentials
            </p>
          )}
          <div>
            <label
              htmlFor="admin-email"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Admin email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@slidesol.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso sm:h-10 ${FOCUS_RING}`}
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster pl-3 pr-10 text-sm text-espresso focus:border-espresso sm:h-10 ${FOCUS_RING}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className={`absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[4px] text-ink-muted hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
              >
                {showPassword ? (
                  <EyeOff size={16} strokeWidth={1.5} />
                ) : (
                  <Eye size={16} strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`h-11 w-full rounded-[4px] bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 sm:h-10 ${FOCUS_RING}`}
          >
            {loading ? "Signing in..." : "Sign in to admin"}
          </button>
        </form>

        <div className="mt-6 space-y-2 border-t border-hairline pt-4 text-xs">
          {!isProduction && (
            <>
              <button
                type="button"
                disabled={seeding}
                onClick={handleQuickSeed}
                className={`inline-flex min-h-[36px] items-center rounded-[4px] text-left text-coffee hover:underline disabled:opacity-60 ${FOCUS_RING}`}
              >
                {seeding
                  ? "Initializing database..."
                  : "Initialize database with sample slippers & admin account"}
              </button>
              {seedNote && (
                <p role="status" className="text-ink-secondary">
                  {seedNote}
                </p>
              )}
            </>
          )}
          <div>
            <Link
              href="/"
              className={`inline-flex min-h-[36px] items-center rounded-[4px] text-ink-muted hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
            >
              Return to storefront
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-alabaster p-4 text-xs text-ink-muted">
          Loading sign-in...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
