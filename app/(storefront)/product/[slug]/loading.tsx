import React from "react";

export default function ProductLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading product details"
      className="mx-auto max-w-[1440px] px-6 pb-20 pt-24 sm:px-8 sm:pt-28 lg:px-10"
    >
      {/* Breadcrumb Skeleton */}
      <div className="mb-8 flex items-center gap-2">
        <div className="h-3 w-12 bg-beige" />
        <div className="h-3 w-2 bg-beige" />
        <div className="h-3 w-20 bg-beige" />
      </div>

      {/* 2-Column Editorial PDP Layout */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: 3:4 Studio Plate & Thumbnails */}
        <div className="space-y-4 lg:col-span-7">
          <div className="aspect-[3/4] w-full border border-hairline bg-studio" />
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="aspect-[3/4] w-full border border-hairline bg-studio"
              />
            ))}
          </div>
        </div>

        {/* Right: Catalog Stamp, Specs, Size Grid & Primary CTA */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3 border-b border-hairline pb-6">
            <div className="h-3 w-20 bg-beige" />
            <div className="h-9 w-3/4 bg-beige" />
            <div className="h-5 w-28 bg-beige" />
          </div>

          <div className="space-y-3">
            <div className="h-3 w-24 bg-beige" />
            <div className="grid grid-cols-5 gap-2">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-11 border border-hairline bg-studio"
                />
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="h-12 w-full bg-beige" />
            <div className="h-11 w-full border border-hairline bg-studio" />
          </div>

          <div className="space-y-2.5 border-t border-hairline pt-6">
            <div className="h-3 w-full bg-beige" />
            <div className="h-3 w-5/6 bg-beige" />
            <div className="h-3 w-2/3 bg-beige" />
          </div>
        </div>
      </div>
    </div>
  );
}
