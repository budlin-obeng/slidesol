"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";

function ResetPasswordContent() {
  const sp = useSearchParams();
  const token = (sp.get("token") || "").trim();
  const clerkConfigured = isClerkConfiguredClient();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setStatus({
        type: "error",
        text: "Reset token is missing from this link.",
      });
      return;
    }
    if (password !== confirmPassword) {
      setStatus({ type: "error", text: "Passwords do not match." });
      return;
    }

    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({
          type: "error",
          text: data.error || "Unable to reset password.",
        });
      } else {
        setStatus({ type: "ok", text: data.message });
        setPassword("");
        setConfirmPassword("");
      }
    } catch {
      setStatus({
        type: "error",
        text: "Network error while updating your password.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 pt-28 pb-20 sm:px-6 sm:pt-32 sm:pb-24">
        <div
          role="alert"
          className="border border-hairline bg-studio p-6 sm:p-8"
        >
          <div className="flex items-center gap-2 text-coffee">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0" />
            <p className="text-xs font-medium">Reset link unavailable</p>
          </div>
          <h1 className="mt-3 font-serif text-2xl font-light text-espresso sm:text-3xl">
            Invalid or expired reset link
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            {clerkConfigured
              ? "Password recovery is managed directly from the sign-in screen. Continue to sign in to request a fresh verification code."
              : "This password reset link is missing a valid token or has expired. Request a new 30-minute reset link from My SLIDESOL."}
          </p>
          <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row">
            <Link
              href={clerkConfigured ? "/sign-in" : "/account"}
              className="inline-flex h-11 w-full items-center justify-center bg-espresso px-5 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
            >
              {clerkConfigured ? "Go to sign in" : "Request a new reset link"}
            </Link>
            <Link
              href="/"
              className="inline-flex h-11 w-full items-center justify-center border border-hairline bg-alabaster px-5 text-xs font-medium text-espresso transition-colors duration-150 hover:border-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
            >
              Return home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 pt-28 pb-20 sm:px-6 sm:pt-32 sm:pb-24">
      <div className="border border-hairline bg-studio p-6 sm:p-8">
        <p className="text-xs font-medium text-ink-muted">My SLIDESOL</p>
        <h1 className="mt-2 font-serif text-2xl font-light text-espresso sm:text-3xl">
          Set a new password
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary tabular-nums">
          Choose a new password between 8 and 72 characters. Signing in with
          your new password invalidates prior sessions.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="reset-password"
              className="mb-1.5 block text-xs font-medium text-ink-secondary"
            >
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 w-full border border-hairline bg-alabaster px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1.5 block text-xs font-medium text-ink-secondary"
            >
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-11 w-full border border-hairline bg-alabaster px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
            />
          </div>

          {status && (
            <p
              role={status.type === "error" ? "alert" : "status"}
              className={`text-xs ${
                status.type === "error" ? "text-red-700" : "text-coffee"
              }`}
            >
              {status.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-12 w-full bg-espresso text-sm font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? "Updating password..." : "Update password"}
          </button>
        </form>

        <div className="mt-6 border-t border-hairline pt-4 text-xs">
          <Link
            href={clerkConfigured ? "/sign-in" : "/account"}
            className="text-coffee underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Return to My SLIDESOL sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 pt-28 pb-20 sm:px-6 sm:pt-32 sm:pb-24 text-sm text-ink-secondary">
          Loading password reset...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
