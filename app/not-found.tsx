import React from "react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <div className="flex min-h-[75dvh] flex-col items-center justify-center bg-alabaster px-4 py-24 text-espresso sm:px-6">
      <div className="w-full max-w-lg border border-hairline bg-studio p-6 text-center sm:p-12">
        <p className="font-serif text-sm font-normal tracking-[0.2em] uppercase text-ink-muted">
          SLIDESOL
        </p>
        <p className="mt-3 text-xs font-medium text-ink-muted tabular-nums">
          404 · Archive entry unavailable
        </p>
        <h1 className="mt-3 font-serif text-3xl font-light text-espresso sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
          The slipper or archive page you requested is no longer available or
          the link may have moved.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 border-t border-hairline pt-6 sm:flex-row">
          <Link
            href="/collections/all"
            className="inline-flex h-11 items-center justify-center bg-espresso px-6 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Explore collections
          </Link>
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
