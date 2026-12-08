"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatMoney } from "@/lib/currency";
import type { SerializedProduct } from "@/lib/catalog-service";

export function ProductCard({ product }: { product: SerializedProduct }) {
  const { currency, isWishlisted, toggleWishlist } = useStore();
  const saved = isWishlisted(product._id);

  const totalStock = product.variants.reduce(
    (sum, v) => sum + v.sizes.reduce((s, sz) => s + sz.stock, 0),
    0
  );

  return (
    <article className="group flex min-w-0 flex-col">
      {/* Studio 3:4 Plate — Pure #FFFFFF surface, stationary frame, Speaker -> Side hover/focus crossfade + subtle clipped zoom */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-studio border border-hairline">
        <Link href={`/product/${product.slug}`} className="block h-full w-full">
          <Image
            src={product.images.speaker}
            alt={`${product.name} — Front view`}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-[opacity,transform] duration-500 ease-editorial group-hover:opacity-0 group-hover:scale-[1.03] group-focus-within:opacity-0 group-focus-within:scale-[1.03]"
          />
          <Image
            src={product.images.side}
            alt={`${product.name} — Side view`}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover opacity-0 transition-[opacity,transform] duration-500 ease-editorial group-hover:opacity-100 group-hover:scale-[1.03] group-focus-within:opacity-100 group-focus-within:scale-[1.03]"
          />
        </Link>

        {/* Quiet Wishlist Action */}
        <button
          type="button"
          onClick={() => toggleWishlist(product._id)}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className="absolute right-2 top-2 sm:right-3 sm:top-3 flex h-11 w-11 items-center justify-center bg-alabaster/85 text-espresso hover:bg-alabaster transition-colors duration-150"
        >
          <Heart
            size={16}
            strokeWidth={1.5}
            className={saved ? "fill-coffee text-coffee" : "text-espresso"}
          />
        </button>

        {totalStock === 0 && (
          <span className="absolute left-2 top-2 sm:left-3 sm:top-3 bg-alabaster/90 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-medium text-ink-secondary">
            Sold out
          </span>
        )}
      </div>

      {/* Signature Catalog Stamp + 1px Hairline Divider */}
      <div className="mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-hairline min-w-0">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <span className="shrink-0 whitespace-nowrap text-[10px] sm:text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase tabular-nums">
            {product.productCode}
          </span>
          <div role="group" className="flex shrink-0 items-center gap-1 sm:gap-1.5" aria-label="Available colorways">
            {product.variants.map((variant) => (
              <span
                key={variant.colorName}
                title={variant.colorName}
                style={{ backgroundColor: variant.colorHex }}
                className="h-2.5 w-2.5 border border-hairline"
              />
            ))}
          </div>
        </div>

        <div className="mt-1.5 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3 min-w-0">
          <Link
            href={`/product/${product.slug}`}
            className="min-w-0 text-[13px] sm:text-sm font-medium leading-snug text-espresso hover:text-coffee transition-colors duration-150 truncate"
          >
            {product.name}
          </Link>
          <span className="shrink-0 whitespace-nowrap text-[13px] sm:text-sm font-normal text-espresso tabular-nums">
            {formatMoney(product.priceGHS, currency)}
          </span>
        </div>

        <p className="mt-0.5 text-[11px] sm:text-xs text-ink-muted truncate">
          {product.collectionName} · {product.style}
        </p>
      </div>
    </article>
  );
}
