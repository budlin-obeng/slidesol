import React from "react";

export default function CollectionLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading collection"
      className="mx-auto max-w-[1440px] px-4 pb-16 pt-20 sm:px-8 sm:pb-20 sm:pt-28 lg:px-10"
    >
      {/* Editorial Header Skeleton */}
      <div className="border-b border-hairline pb-8">
        <div className="h-3 w-24 bg-beige" />
        <div className="mt-4 h-10 w-56 max-w-full bg-beige sm:h-12 sm:w-72" />
        <div className="mt-3 h-4 w-80 max-w-full bg-beige" />
      </div>

      {/* Filter Bar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline py-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-24 border border-hairline bg-studio" />
          <div className="h-9 w-24 border border-hairline bg-studio" />
        </div>
        <div className="h-9 w-36 border border-hairline bg-studio" />
      </div>

      {/* 3:4 Studio Product Grid Skeleton */}
      <div className="mt-8 sm:mt-10 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-14 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="flex flex-col">
            <div className="aspect-[3/4] w-full border border-hairline bg-studio" />
            <div className="mt-2.5 sm:mt-4 space-y-2 border-t border-hairline pt-2 sm:pt-3">
              <div className="h-3 w-16 bg-beige" />
              <div className="h-4 w-44 max-w-full bg-beige" />
              <div className="h-4 w-24 bg-beige" />
              <div className="pt-2">
                <div className="h-11 sm:h-10 w-full border border-hairline bg-alabaster" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
