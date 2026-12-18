"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatMoney } from "@/lib/currency";
import type { SerializedProduct } from "@/lib/catalog-service";

const FALLBACK_PRODUCT_IMAGE = "/images/products/sld-001-speaker.jpg";

export function ProductCard({ product }: { product: SerializedProduct }) {
  const { currency, isWishlisted, toggleWishlist, openQuickAdd, footProfile } =
    useStore();
  const saved = isWishlisted(product._id);

  const savedEu = footProfile?.recommendedEu?.trim() || "";
  const inStockInSavedEu = Boolean(
    savedEu &&
      product.variants.some((v) =>
        v.sizes.some(
          (s) =>
            s.size.trim().toLowerCase() === savedEu.toLowerCase() && s.stock > 0
        )
      )
  );

  const [failedSpeakerSrc, setFailedSpeakerSrc] = useState<string | null>(null);
  const [failedSideSrc, setFailedSideSrc] = useState<string | null>(null);
  const [hasHovered, setHasHovered] = useState(false);

  const totalStock = product.variants.reduce(
    (sum, v) => sum + v.sizes.reduce((s, sz) => s + sz.stock, 0),
    0
  );

  const speakerSrc =
    !product.images.speaker || failedSpeakerSrc === product.images.speaker
      ? FALLBACK_PRODUCT_IMAGE
      : product.images.speaker;

  const sideSrc =
    !product.images.side || failedSideSrc === product.images.side
      ? speakerSrc
      : product.images.side;

  const canCrossfade = hasHovered && sideSrc !== speakerSrc;

  return (
    <article className="group flex h-full min-w-0 flex-col">
      {/* Studio 3:4 Plate — Pure #FFFFFF surface, stationary frame, subtle crossfade */}
      <div
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") {
            setHasHovered(true);
          }
        }}
        className="relative aspect-[3/4] w-full overflow-hidden border border-hairline bg-studio"
      >
        <Link href={`/product/${product.slug}`} className="block h-full w-full">
          <Image
            src={speakerSrc}
            alt={product.name}
            fill
            sizes="(max-width: 1024px) 50vw, 33vw"
            onError={() => {
              if (product.images.speaker) {
                setFailedSpeakerSrc(product.images.speaker);
              }
            }}
            className={`object-cover transition-[opacity,transform] duration-500 ease-editorial ${
              canCrossfade
                ? "group-hover:opacity-0 group-hover:scale-[1.03] group-focus-within:opacity-0 group-focus-within:scale-[1.03]"
                : ""
            }`}
          />
          {canCrossfade && (
            <Image
              src={sideSrc}
              alt={`${product.name} side view`}
              fill
              sizes="(max-width: 1024px) 50vw, 33vw"
              onError={() => {
                if (product.images.side) {
                  setFailedSideSrc(product.images.side);
                }
              }}
              className="object-cover opacity-0 transition-[opacity,transform] duration-500 ease-editorial group-hover:opacity-100 group-hover:scale-[1.03] group-focus-within:opacity-100 group-focus-within:scale-[1.03]"
            />
          )}
        </Link>

        {/* Quiet Transparent Wishlist Action */}
        <button
          type="button"
          onClick={() => toggleWishlist(product._id)}
          aria-pressed={saved}
          aria-label={
            saved
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
          className="absolute right-0.5 top-0.5 sm:right-2 sm:top-2 flex h-11 w-11 items-center justify-center bg-transparent text-espresso hover:opacity-70 transition-opacity duration-150"
        >
          <Heart
            size={16}
            strokeWidth={1.5}
            className={saved ? "fill-coffee text-coffee" : "text-espresso"}
          />
        </button>

        {totalStock === 0 && (
          <span className="absolute left-2 top-2 sm:left-3 sm:top-3 bg-alabaster/90 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-medium text-ink-secondary">
            Sold out
          </span>
        )}
      </div>

      {/* Clean, Airy Product Details */}
      <div className="mt-2.5 sm:mt-4 flex flex-1 flex-col space-y-1 sm:space-y-1.5 border-t border-hairline pt-2 sm:pt-3 min-w-0">
        <p className="truncate text-[10px] sm:text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.12em] text-ink-muted tabular-nums">
          {product.productCode}
        </p>

        <Link
          href={`/product/${product.slug}`}
          className="block line-clamp-2 sm:truncate text-[13px] font-medium leading-snug text-espresso hover:text-coffee transition-colors duration-150 sm:text-base"
        >
          {product.name}
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 sm:gap-3">
          <span className="text-[13px] sm:text-sm font-normal text-ink-secondary tabular-nums whitespace-nowrap">
            {formatMoney(product.priceGHS, currency)}
          </span>

          {product.variants.length > 0 && (
            <div
              role="group"
              aria-label="Colors"
              className="flex shrink-0 items-center gap-1 sm:gap-1.5"
            >
              {product.variants.slice(0, 5).map((variant) => (
                <span
                  key={variant.colorName}
                  title={variant.colorName}
                  style={{ backgroundColor: variant.colorHex }}
                  className="h-2.5 w-2.5 border border-hairline"
                />
              ))}
            </div>
          )}
        </div>

        {inStockInSavedEu && (
          <p className="truncate text-[10px] sm:text-[11px] text-coffee tabular-nums">
            In stock in EU {savedEu}
          </p>
        )}

        <div className="mt-auto pt-2">
          {totalStock === 0 ? (
            <button
              type="button"
              disabled
              className="flex min-h-[44px] sm:min-h-[38px] w-full items-center justify-center border border-hairline bg-alabaster px-2 sm:px-3 text-xs font-medium text-ink-muted opacity-60 cursor-not-allowed"
            >
              Sold out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openQuickAdd(product)}
              className="flex min-h-[44px] sm:min-h-[38px] w-full items-center justify-center border border-hairline bg-alabaster px-2 sm:px-3 text-xs font-medium text-espresso hover:border-espresso active:bg-beige/40 transition-colors duration-150"
            >
              + Quick add
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
