"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only in development without exposing stack traces to customers
    if (process.env.NODE_ENV !== "production") {
      console.error("SLIDESOL boundary error:", error?.digest || "unexpected");
    }
  }, [error]);

  return (
    <div className="flex min-h-[75dvh] flex-col items-center justify-center bg-alabaster px-4 py-24 text-espresso sm:px-6">
      <div className="w-full max-w-lg border border-hairline bg-studio p-6 text-center sm:p-12">
        <p className="font-serif text-sm font-normal tracking-[0.2em] uppercase text-ink-muted">
          SLIDESOL
        </p>
        <h1 className="mt-4 font-serif text-3xl font-light text-espresso sm:text-4xl">
          Something went wrong
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
          We encountered a temporary interruption while loading this page. Your
          shopping bag and saved preferences remain intact.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 border-t border-hairline pt-6 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 items-center justify-center bg-espresso px-6 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center border border-espresso bg-alabaster px-6 text-xs font-medium text-espresso transition-colors duration-150 hover:bg-beige focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Return home
          </Link>
        </div>
      </div>
    </div>
  );
}
