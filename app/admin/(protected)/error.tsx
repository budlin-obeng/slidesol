"use client";

import Link from "next/link";

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[70vh] bg-[#FAF8F5] text-[#1F1814] flex items-center justify-center px-6 py-24">
      <div className="max-w-md w-full border border-[#1F1814]/15 bg-[#FAF8F5] p-8 sm:p-10 text-center space-y-6">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#1F1814]/60">
          SLIDESOL Admin Console
        </p>
        <div className="space-y-3">
          <h1 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-[#1F1814]">
            Unable to Load View
          </h1>
          <p className="text-sm leading-relaxed text-[#1F1814]/70">
            A temporary service interruption prevented this admin section from
            rendering. Retry to reconnect.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto px-6 py-2.5 text-xs uppercase tracking-[0.18em] border border-[#1F1814] text-[#1F1814] hover:bg-[#1F1814] hover:text-[#FAF8F5] transition-colors cursor-pointer"
          >
            Retry
          </button>
          <Link
            href="/admin"
            className="w-full sm:w-auto px-6 py-2.5 text-xs uppercase tracking-[0.18em] border border-[#1F1814]/25 text-[#1F1814]/80 hover:border-[#1F1814] hover:text-[#1F1814] transition-colors"
          >
            Admin Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
