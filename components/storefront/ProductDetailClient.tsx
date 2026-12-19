"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Heart,
  MessageCircle,
  Ruler,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Camera,
  Bell,
  MapPin,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatMoney, formatGHS } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";
import { SITE_CONFIG, buildWhatsAppInquiryUrl } from "@/lib/site-config";
import { ProductCard } from "@/components/storefront/ProductCard";
import { FootScanner } from "@/components/storefront/FootScanner";
import { ProductReviews } from "@/components/storefront/ProductReviews";
import { useDialogAccessibility } from "@/components/storefront/useDialogAccessibility";
import type { SerializedProduct } from "@/lib/catalog-service";

interface ProductDetailClientProps {
  product: SerializedProduct;
  relatedProducts: SerializedProduct[];
}

const FALLBACK_PRODUCT_IMAGE = "/images/products/sld-001-speaker.jpg";
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
type AngleKey = "speaker" | "side" | "top" | "onFoot";

export function ProductDetailClient({
  product,
  relatedProducts,
}: ProductDetailClientProps) {
  const prefersReducedMotion = useReducedMotion();
  const {
    currency,
    addToBag,
    openDrawer,
    isWishlisted,
    toggleWishlist,
    recentlyViewed,
    recordRecentlyViewed,
    footProfile,
  } = useStore();

  const [activeAngle, setActiveAngle] = useState<AngleKey>("speaker");
  const [mobileSlideIndex, setMobileSlideIndex] = useState(0);
  const [showStickyBuyBar, setShowStickyBuyBar] = useState(false);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const currentVariant = product.variants[selectedColorIndex] || product.variants[0];

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);

  const firstAvailableSize =
    currentVariant?.sizes.find((s) => s.stock > 0)?.size ||
    currentVariant?.sizes[0]?.size ||
    "";
  const [selectedSize, setSelectedSize] = useState(firstAvailableSize);
  const [sizeUnit, setSizeUnit] = useState<"EU" | "US">("EU");
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeGuideTab, setSizeGuideTab] = useState<"scan" | "chart">("scan");
  const [openAccordion, setOpenAccordion] = useState<string>("details");
  const [addedNotice, setAddedNotice] = useState(false);
  const [restockEmail, setRestockEmail] = useState("");
  const [restockSubmitting, setRestockSubmitting] = useState(false);
  const [restockFeedback, setRestockFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [scanUnavailableNotice, setScanUnavailableNotice] = useState<{
    euSize: string;
    message: string;
  } | null>(null);
  const [colorwaySwitchNotice, setColorwaySwitchNotice] = useState("");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const primaryAddBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);
  const lightboxStageRef = useRef<HTMLDivElement | null>(null);
  const zoomScaleRef = useRef(1);
  const panOffsetRef = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchStartRef = useRef<{ distance: number; scale: number } | null>(null);
  const didMoveRef = useRef(false);
  const didPinchRef = useRef(false);

  useEffect(() => {
    zoomScaleRef.current = zoomScale;
  }, [zoomScale]);

  useEffect(() => {
    panOffsetRef.current = panOffset;
  }, [panOffset]);

  const angles = useMemo(() => {
    const vImgs = currentVariant?.images;
    const speakerSrc = vImgs?.speaker?.trim() || product.images.speaker;
    const sideSrc = vImgs?.side?.trim() || product.images.side;
    const topSrc = vImgs?.top?.trim() || product.images.top;
    const onFootSrc =
      vImgs?.onFoot?.trim() || product.images.onFoot?.trim() || "";

    const list: { key: AngleKey; label: string; src: string }[] = [
      { key: "speaker", label: "Front view", src: speakerSrc },
      { key: "side", label: "Side view", src: sideSrc },
      { key: "top", label: "Top view", src: topSrc },
    ];
    if (onFootSrc) {
      list.push({ key: "onFoot", label: "On-foot view", src: onFootSrc });
    }
    return list;
  }, [currentVariant, product.images]);

  const resetLightboxZoom = useCallback(() => {
    setZoomScale(1);
    zoomScaleRef.current = 1;
    setPanOffset({ x: 0, y: 0 });
    panOffsetRef.current = { x: 0, y: 0 };
    setIsDraggingPan(false);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    resetLightboxZoom();
  }, [resetLightboxZoom]);

  const openLightboxAt = useCallback(
    (index: number) => {
      const safeIdx = Math.max(0, Math.min(angles.length - 1, index));
      setLightboxIndex(safeIdx);
      resetLightboxZoom();
      setLightboxOpen(true);
    },
    [angles.length, resetLightboxZoom]
  );

  const stepLightbox = useCallback(
    (delta: number) => {
      setLightboxIndex((prev) => (prev + delta + angles.length) % angles.length);
      resetLightboxZoom();
    },
    [angles.length, resetLightboxZoom]
  );

  const clampPanOffset = useCallback(
    (x: number, y: number, scale: number) => {
      if (scale <= 1) return { x: 0, y: 0 };
      const stage = lightboxStageRef.current;
      const maxX = stage ? (stage.clientWidth * (scale - 1)) / 2 : 300;
      const maxY = stage ? (stage.clientHeight * (scale - 1)) / 2 : 300;
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    []
  );

  const lightboxDialogRef = useDialogAccessibility<HTMLDivElement>(
    lightboxOpen,
    closeLightbox
  );

  const resolveImageSrc = useCallback(
    (src: string | undefined) => {
      if (!src || failedImages[src]) return FALLBACK_PRODUCT_IMAGE;
      return src;
    },
    [failedImages]
  );

  const markImageFailed = useCallback((src: string | undefined) => {
    if (!src) return;
    setFailedImages((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  }, []);
  const closeSizeGuide = useCallback(() => {
    setSizeGuideOpen(false);
    setScanUnavailableNotice(null);
  }, []);
  const sizeGuideDialogRef = useDialogAccessibility<HTMLDivElement>(
    sizeGuideOpen,
    closeSizeGuide
  );

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) {
        clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!sizeGuideOpen && !lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [sizeGuideOpen, lightboxOpen]);

  useEffect(() => {
    if (!lightboxOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepLightbox(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepLightbox(1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, stepLightbox]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const stageEl = lightboxStageRef.current;
    if (!stageEl) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const delta = -e.deltaY * 0.0025;
      const nextScale = Math.max(1, Math.min(3, zoomScaleRef.current + delta));
      zoomScaleRef.current = nextScale;
      setZoomScale(nextScale);
      if (nextScale <= 1.02) {
        zoomScaleRef.current = 1;
        setZoomScale(1);
        panOffsetRef.current = { x: 0, y: 0 };
        setPanOffset({ x: 0, y: 0 });
      } else {
        const clamped = clampPanOffset(
          panOffsetRef.current.x,
          panOffsetRef.current.y,
          nextScale
        );
        panOffsetRef.current = clamped;
        setPanOffset(clamped);
      }
    }

    stageEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", handleWheel);
  }, [lightboxOpen, clampPanOffset]);

  function handleSelectColorway(nextIdx: number) {
    setSelectedColorIndex(nextIdx);
    setColorwaySwitchNotice("");
    const nextVariant = product.variants[nextIdx];
    if (!nextVariant) return;

    const nextHasOnFoot = Boolean(
      nextVariant.images?.onFoot?.trim() || product.images.onFoot?.trim()
    );
    if (activeAngle === "onFoot" && !nextHasOnFoot) {
      setActiveAngle("speaker");
    }
    setMobileSlideIndex(0);
    if (mobileCarouselRef.current) {
      mobileCarouselRef.current.scrollTo({ left: 0, behavior: "auto" });
    }

    const stillValid = nextVariant.sizes.some(
      (s) => s.size === selectedSize && s.stock > 0
    );
    if (!stillValid) {
      setSelectedSize(
        nextVariant.sizes.find((s) => s.stock > 0)?.size ||
          nextVariant.sizes[0]?.size ||
          ""
      );
    }
  }

  useEffect(() => {
    recordRecentlyViewed({
      productCode: product.productCode,
      name: product.name,
      slug: product.slug,
      image: product.images.speaker,
      priceGHS: product.priceGHS,
    });
  }, [product, recordRecentlyViewed]);

  const activeSizeObj = currentVariant?.sizes.find((s) => s.size === selectedSize);
  const currentStock = activeSizeObj?.stock ?? 0;
  const saved = isWishlisted(product._id);

  const availableSizes = useMemo(
    () =>
      currentVariant?.sizes
        .filter((s) => s.stock > 0)
        .map((s) => s.size) || [],
    [currentVariant]
  );

  function euToUsLabel(eu: string) {
    const row = SITE_CONFIG.sizeChart.find((r) => r.eu === eu);
    if (!row) return eu;
    if (product.category === "Unisex") {
      return `W ${row.usWomen} / M ${row.usMen}`;
    }
    return product.category === "Women" ? row.usWomen : row.usMen;
  }

  useEffect(() => {
    setRestockFeedback(null);
  }, [selectedColorIndex, selectedSize]);

  useEffect(() => {
    const target = primaryAddBtnRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBuyBar(!entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  function handleAddToBag() {
    if (!currentVariant || !selectedSize || currentStock <= 0) return;

    addToBag({
      productId: product._id,
      productCode: product.productCode,
      name: product.name,
      slug: product.slug,
      image: currentVariant.images?.speaker?.trim() || product.images.speaker,
      color: currentVariant.colorName,
      colorHex: currentVariant.colorHex,
      size: selectedSize,
      quantity: 1,
      unitPriceGHS: product.priceGHS,
      maxStock: currentStock,
    });

    setAddedNotice(true);
    openDrawer("bag");
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => setAddedNotice(false), 2000);
  }

  async function handleRestockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentVariant || !selectedSize || !restockEmail.trim() || restockSubmitting) {
      return;
    }
    setRestockSubmitting(true);
    setRestockFeedback(null);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      message?: string;
      error?: string;
    }>("/api/back-in-stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productCode: product.productCode,
        productName: product.name,
        color: currentVariant.colorName,
        size: selectedSize,
        email: restockEmail.trim(),
      }),
    });
    if (!ok) {
      setRestockFeedback({
        type: "error",
        text: data?.error || fetchError || "Unable to save restock alert.",
      });
    } else {
      setRestockFeedback({
        type: "ok",
        text: data?.message || "Restock alert saved.",
      });
      setRestockEmail("");
    }
    setRestockSubmitting(false);
  }

  const activeAngleIndex = Math.max(
    0,
    angles.findIndex((a) => a.key === activeAngle)
  );
  const activeAngleObj = angles[activeAngleIndex] || angles[0];
  const activeImageSrc = activeAngleObj.src;
  const lightboxAngleObj = angles[lightboxIndex] || angles[0];

  function toggleLightboxZoom() {
    if (zoomScaleRef.current > 1.05) {
      resetLightboxZoom();
    } else {
      zoomScaleRef.current = 2;
      setZoomScale(2);
      panOffsetRef.current = { x: 0, y: 0 };
      setPanOffset({ x: 0, y: 0 });
    }
  }

  function handleLightboxPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {
        distance: Math.max(1, dist),
        scale: zoomScaleRef.current,
      };
      dragStartRef.current = null;
      didPinchRef.current = true;
      setIsDraggingPan(false);
      return;
    }

    if (activePointersRef.current.size === 1) {
      didMoveRef.current = false;
      didPinchRef.current = false;
      dragStartRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: panOffsetRef.current.x,
        originY: panOffsetRef.current.y,
      };
      if (zoomScaleRef.current > 1.05) {
        setIsDraggingPan(true);
      }
    }
  }

  function handleLightboxPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStartRef.current.distance;
      const nextScale = Math.max(
        1,
        Math.min(3, pinchStartRef.current.scale * ratio)
      );
      zoomScaleRef.current = nextScale;
      setZoomScale(nextScale);
      const clamped = clampPanOffset(
        panOffsetRef.current.x,
        panOffsetRef.current.y,
        nextScale
      );
      panOffsetRef.current = clamped;
      setPanOffset(clamped);
      return;
    }

    if (
      activePointersRef.current.size === 1 &&
      dragStartRef.current &&
      dragStartRef.current.pointerId === e.pointerId
    ) {
      const dx = e.clientX - dragStartRef.current.startX;
      const dy = e.clientY - dragStartRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        didMoveRef.current = true;
      }
      if (zoomScaleRef.current > 1.05) {
        const clamped = clampPanOffset(
          dragStartRef.current.originX + dx,
          dragStartRef.current.originY + dy,
          zoomScaleRef.current
        );
        panOffsetRef.current = clamped;
        setPanOffset(clamped);
      }
    }
  }

  function handleLightboxPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointersRef.current.delete(e.pointerId);

    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    if (activePointersRef.current.size === 1) {
      const [remainingId, pt] = Array.from(activePointersRef.current.entries())[0];
      dragStartRef.current = {
        pointerId: remainingId,
        startX: pt.x,
        startY: pt.y,
        originX: panOffsetRef.current.x,
        originY: panOffsetRef.current.y,
      };
      return;
    }

    setIsDraggingPan(false);
    const wasTap = !didMoveRef.current && !didPinchRef.current;
    dragStartRef.current = null;

    if (zoomScaleRef.current <= 1.02 && !wasTap) {
      resetLightboxZoom();
      return;
    }

    if (wasTap) {
      toggleLightboxZoom();
    }
  }

  const recentExcludingCurrent = recentlyViewed.filter((r) => r.slug !== product.slug);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-20 pb-24 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 sm:mb-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted"
      >
        <Link href="/" className="inline-flex min-h-[44px] lg:min-h-0 lg:py-1 items-center hover:text-espresso">
          Home
        </Link>
        <span>/</span>
        <Link href="/collections/all" className="inline-flex min-h-[44px] lg:min-h-0 lg:py-1 items-center hover:text-espresso">
          Shop
        </Link>
        <span>/</span>
        <span className="min-w-0 truncate text-espresso">{product.name}</span>
      </nav>

      {/* Main PDP Grid */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: Portrait 3:4 Studio Gallery */}
        <div className="min-w-0 lg:col-span-7 lg:sticky lg:top-24 lg:self-start">
          {/* Mobile Swipeable Scroll-Snap Carousel (< 640px) */}
          <div className="relative sm:hidden">
            <div
              ref={mobileCarouselRef}
              role="region"
              aria-label={`${product.name} photo gallery`}
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.clientWidth > 0) {
                  const idx = Math.max(
                    0,
                    Math.min(angles.length - 1, Math.round(el.scrollLeft / el.clientWidth))
                  );
                  if (idx !== mobileSlideIndex) setMobileSlideIndex(idx);
                }
              }}
              className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth border border-hairline bg-studio [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {angles.map((angle, idx) => (
                <button
                  key={`${selectedColorIndex}-${angle.key}`}
                  type="button"
                  onClick={() => openLightboxAt(idx)}
                  aria-label={`Inspect ${product.name} ${angle.label.toLowerCase()} full screen`}
                  className="relative aspect-[3/4] w-full shrink-0 snap-center bg-studio focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-coffee"
                >
                  <Image
                    src={resolveImageSrc(angle.src)}
                    alt={`${product.name} — ${currentVariant?.colorName ? `${currentVariant.colorName} ` : ""}${angle.label}`}
                    fill
                    priority={idx === 0}
                    sizes="100vw"
                    onError={() => markImageFailed(angle.src)}
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openLightboxAt(mobileSlideIndex)}
              aria-label="Zoom studio photo"
              className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center border border-hairline bg-white/90 text-espresso hover:border-espresso transition-colors duration-150"
            >
              <ZoomIn size={16} strokeWidth={1.5} />
            </button>
            <span
              aria-live="polite"
              className="pointer-events-none absolute bottom-3 right-3 bg-alabaster/90 px-2.5 py-1 text-[11px] font-medium text-espresso tabular-nums"
            >
              {mobileSlideIndex + 1} / {angles.length}
            </span>
          </div>

          {/* Desktop Studio Gallery (>= 640px) */}
          <div className="hidden sm:grid sm:grid-cols-12 sm:gap-4">
            {/* Thumbnails */}
            <div className="sm:col-span-2 flex flex-col gap-3">
              {angles.map((angle) => (
                <button
                  key={`${selectedColorIndex}-${angle.key}`}
                  type="button"
                  aria-label={`View ${angle.label.toLowerCase()}`}
                  aria-pressed={activeAngleObj.key === angle.key}
                  onClick={() => setActiveAngle(angle.key)}
                  className={`group relative aspect-[3/4] w-full overflow-hidden border bg-studio transition-colors duration-150 ${
                    activeAngleObj.key === angle.key
                      ? "border-espresso"
                      : "border-hairline hover:border-dusty"
                  }`}
                >
                  <Image
                    src={resolveImageSrc(angle.src)}
                    alt={`${product.name} — ${currentVariant?.colorName ? `${currentVariant.colorName} ` : ""}${angle.label}`}
                    fill
                    sizes="120px"
                    onError={() => markImageFailed(angle.src)}
                    className="object-cover"
                  />
                </button>
              ))}
            </div>

            {/* Primary 3:4 Portrait Stage */}
            <div className="sm:col-span-10">
              <div className="group relative aspect-[3/4] w-full lg:max-w-[calc((100svh-7.5rem)*0.75)] overflow-hidden border border-hairline bg-studio">
                <button
                  type="button"
                  onClick={() => openLightboxAt(activeAngleIndex)}
                  aria-label={`Open full-screen leather zoom for ${activeAngleObj.label.toLowerCase()}`}
                  className="relative block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-coffee"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`${selectedColorIndex}-${activeAngleObj.key}-${activeImageSrc}`}
                      initial={{ opacity: prefersReducedMotion ? 1 : 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: prefersReducedMotion ? 1 : 0 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.22,
                        ease: EASE,
                      }}
                      className="relative h-full w-full"
                    >
                      <Image
                        src={resolveImageSrc(activeImageSrc)}
                        alt={`${product.name} — ${currentVariant?.colorName ? `${currentVariant.colorName} ` : ""}${activeAngleObj.label}`}
                        fill
                        priority
                        sizes="(max-width: 1024px) 80vw, 52vw"
                        onError={() => markImageFailed(activeImageSrc)}
                        className="object-cover"
                      />
                    </motion.div>
                  </AnimatePresence>
                </button>
                <button
                  type="button"
                  onClick={() => openLightboxAt(activeAngleIndex)}
                  aria-label="Inspect leather detail"
                  className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center border border-hairline bg-white/95 text-espresso hover:border-espresso transition-colors duration-150"
                >
                  <ZoomIn size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Specs & Purchase Column */}
        <div className="min-w-0 lg:col-span-5 lg:pl-4">
          {/* Signature Catalog Stamp + 1px Hairline */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
            <span className="text-xs font-medium tracking-[0.1em] text-ink-muted uppercase tabular-nums">
              {product.productCode}
            </span>
            <span className="text-xs text-ink-muted">
              {product.category}
            </span>
          </div>

          <h1 className="mt-5 font-serif text-3xl sm:text-4xl font-light text-espresso">
            {product.name}
          </h1>

          {/* Price */}
          <div className="mt-3 sm:mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xl sm:text-2xl font-normal text-espresso tabular-nums">
              {formatMoney(product.priceGHS, currency)}
            </span>
            {currency !== "GHS" && (
              <span className="text-xs text-ink-muted tabular-nums">
                Charged in GHS: {formatGHS(product.priceGHS)}
              </span>
            )}
          </div>

          <p className="mt-5 text-sm leading-relaxed text-ink-secondary">
            {product.description}
          </p>

          {/* Color Selector */}
          <div className="mt-8 border-t border-hairline pt-6">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-ink-muted">Color</span>
              <span className="font-medium text-espresso">{currentVariant?.colorName}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {product.variants.map((variant, idx) => (
                <button
                  key={variant.colorName}
                  type="button"
                  aria-pressed={selectedColorIndex === idx}
                  onClick={() => handleSelectColorway(idx)}
                  aria-label={`Select color ${variant.colorName}`}
                  className={`flex min-h-[44px] items-center gap-2 border px-3.5 py-2 text-xs transition-colors duration-150 ${
                    selectedColorIndex === idx
                      ? "border-espresso bg-studio text-espresso font-medium"
                      : "border-hairline bg-alabaster text-ink-secondary hover:border-espresso"
                  }`}
                >
                  <span
                    style={{ backgroundColor: variant.colorHex }}
                    className="h-3.5 w-3.5 shrink-0 border border-hairline"
                  />
                  <span>{variant.colorName}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs text-ink-muted">Size</span>
                <div className="inline-flex border border-hairline bg-studio text-[11px]">
                  {(["EU", "US"] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={sizeUnit === unit}
                      onClick={() => setSizeUnit(unit)}
                      className={`min-h-[44px] lg:min-h-[36px] min-w-[44px] lg:min-w-[36px] px-2.5 font-medium transition-colors duration-150 ${
                        sizeUnit === unit
                          ? "bg-espresso text-alabaster"
                          : "text-ink-secondary hover:text-espresso"
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSizeGuideTab("scan");
                  setSizeGuideOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-coffee hover:underline underline-offset-4"
              >
                <Ruler size={16} strokeWidth={1.5} />
                <span>Size guide</span>
              </button>
            </div>

            {/* Saved Foot Fit Recommendation Banner */}
            {footProfile && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-hairline bg-beige/40 px-3.5 py-2.5 text-xs">
                <span className="text-ink-secondary tabular-nums">
                  Your measured fit:{" "}
                  <strong className="font-medium text-espresso">
                    EU {footProfile.recommendedEu}
                  </strong>{" "}
                  ({footProfile.lengthCm.toFixed(1)} cm)
                </span>
                {currentVariant?.sizes.some(
                  (s) => s.size === footProfile.recommendedEu && s.stock > 0
                ) ? (
                  <button
                    type="button"
                    onClick={() => setSelectedSize(footProfile.recommendedEu)}
                    className="inline-flex min-h-[44px] -my-2 px-1 items-center font-medium text-coffee hover:underline"
                  >
                    {selectedSize === footProfile.recommendedEu
                      ? "Selected"
                      : `Select EU ${footProfile.recommendedEu}`}
                  </button>
                ) : (
                  <span className="text-ink-muted">Unavailable in this colorway</span>
                )}
              </div>
            )}

            <div
              className={`mt-3 grid gap-2 ${
                sizeUnit === "US" && product.category === "Unisex"
                  ? "grid-cols-3 sm:grid-cols-4"
                  : "grid-cols-4 sm:grid-cols-5"
              }`}
            >
              {currentVariant?.sizes.map((s) => {
                const out = s.stock <= 0;
                const active = selectedSize === s.size;
                const displayLabel = sizeUnit === "EU" ? s.size : euToUsLabel(s.size);
                return (
                  <button
                    key={s.size}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${sizeUnit} ${displayLabel}${out ? ", sold out" : ""}`}
                    onClick={() => {
                      setSelectedSize(s.size);
                      setColorwaySwitchNotice("");
                    }}
                    className={`h-11 border px-1.5 font-medium tabular-nums transition-colors duration-150 ${
                      sizeUnit === "US" && product.category === "Unisex"
                        ? "text-[11px]"
                        : "text-xs"
                    } ${
                      active
                        ? out
                          ? "border-coffee bg-beige text-espresso line-through"
                          : "border-espresso bg-espresso text-alabaster"
                        : out
                          ? "border-hairline bg-beige/40 text-ink-muted line-through hover:border-coffee"
                          : "border-hairline bg-studio text-espresso hover:border-espresso"
                    }`}
                  >
                    {displayLabel}
                  </button>
                );
              })}
            </div>

            {colorwaySwitchNotice && (
              <p className="mt-2.5 text-xs text-coffee" role="status" aria-live="polite">
                {colorwaySwitchNotice}
              </p>
            )}

            {/* Live Stock / Low-Stock Indicator */}
            <div className="mt-4 text-xs tabular-nums" aria-live="polite">
              {currentStock === 0 ? (
                <span className="text-red-700 font-medium">
                  Sold out in EU {selectedSize}. Enter your email below for restock updates.
                </span>
              ) : currentStock <= 3 ? (
                <span className="text-coffee font-medium">
                  Only {currentStock} left in EU {selectedSize}
                </span>
              ) : (
                <span className="text-ink-muted">In stock · Ready to ship from Accra</span>
              )}
            </div>

            {/* Back-in-Stock Alert Form when Selected Size is Sold Out */}
            {currentStock === 0 && (
              <form
                onSubmit={handleRestockSubmit}
                className="mt-5 border border-hairline bg-beige/40 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-espresso">
                  <Bell size={16} strokeWidth={1.5} className="text-coffee shrink-0" />
                  <span className="tabular-nums">Email me when EU {selectedSize} is back</span>
                </div>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <label htmlFor="restock-email" className="sr-only">
                    Email address for restock alert
                  </label>
                  <input
                    id="restock-email"
                    type="email"
                    required
                    value={restockEmail}
                    onChange={(e) => setRestockEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full min-h-11 flex-none sm:flex-1 min-w-0 border border-hairline bg-studio px-3 text-base sm:text-xs text-espresso focus:border-espresso focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={restockSubmitting}
                    className="min-h-11 bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                  >
                    {restockSubmitting ? "Saving..." : "Notify me"}
                  </button>
                </div>
                {restockFeedback && (
                  <p
                    role={restockFeedback.type === "error" ? "alert" : "status"}
                    aria-live="polite"
                    className={`text-xs ${
                      restockFeedback.type === "error" ? "text-red-700" : "text-coffee"
                    }`}
                  >
                    {restockFeedback.text}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Primary Actions */}
          <div className="mt-9 space-y-3.5">
            <div className="flex items-stretch gap-3">
              <button
                ref={primaryAddBtnRef}
                type="button"
                disabled={currentStock <= 0}
                onClick={handleAddToBag}
                className="flex h-12 flex-1 items-center justify-center gap-2 bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-espresso"
              >
                {currentStock <= 0 ? (
                  <span>Sold out</span>
                ) : addedNotice ? (
                  <>
                    <Check size={16} strokeWidth={1.5} />
                    <span>Added to bag</span>
                  </>
                ) : (
                  <span>Add to bag</span>
                )}
              </button>

              <button
                type="button"
                aria-pressed={saved}
                aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
                onClick={() => toggleWishlist(product._id)}
                className="flex h-12 w-12 shrink-0 items-center justify-center border border-hairline bg-studio text-espresso hover:border-espresso transition-colors duration-150"
              >
                <Heart
                  size={18}
                  strokeWidth={1.5}
                  className={saved ? "fill-coffee text-coffee" : ""}
                />
              </button>
            </div>

            <p className="text-xs text-ink-muted">
              Arrives in a SLIDESOL cotton dust bag &amp; rigid box.
            </p>

            {/* Minimalist WhatsApp Inquiry Link */}
            <a
              href={buildWhatsAppInquiryUrl({
                productName: product.name,
                productCode: product.productCode,
                color: currentVariant?.colorName,
                size: selectedSize,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 border-b border-hairline text-xs font-medium text-ink-secondary hover:text-espresso transition-colors duration-150"
            >
              <MessageCircle size={16} strokeWidth={1.5} />
              <span>Ask on WhatsApp</span>
            </a>
          </div>

          {/* Accordion Tabs */}
          <div className="mt-9 divide-y divide-hairline border-t border-b border-hairline">
            {[
              {
                id: "details",
                title: "Details",
                content: (
                  <ul className="space-y-2 text-sm text-ink-secondary list-disc pl-4">
                    {(product.details.length > 0
                      ? product.details
                      : [
                          "Leather upper",
                          "Cushioned footbed",
                          "Includes cotton dust bag",
                        ]
                    ).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                ),
              },
              {
                id: "delivery",
                title: "Delivery",
                content: (
                  <div className="space-y-3 text-sm text-ink-secondary leading-relaxed tabular-nums">
                    <p>
                      <strong className="font-medium text-espresso">Ghana (Speedaf):</strong>{" "}
                      Accra GHS 40 (1–2 days), Kumasi GHS 50 (2–3 days), other regions GHS 70 (2–4 days).
                    </p>
                    <p>
                      <strong className="font-medium text-espresso">Worldwide (DHL):</strong>{" "}
                      West Africa GHS 350, UK &amp; Europe GHS 550, North America GHS 650, Worldwide GHS 750. Local customs fees are paid to DHL.
                    </p>
                  </div>
                ),
              },
              {
                id: "stores",
                title: "In stores",
                content: (() => {
                  const stockedStores = SITE_CONFIG.stores.filter((store) =>
                    (
                      product.availableStores ??
                      SITE_CONFIG.stores.map((s) => s.id)
                    ).includes(store.id)
                  );
                  return (
                    <div className="space-y-3 text-xs text-ink-secondary">
                      {stockedStores.length > 0 ? (
                        stockedStores.map((store) => (
                          <div
                            key={store.id}
                            className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3 border-b border-hairline pb-2.5 last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-start gap-2">
                              <MapPin size={16} strokeWidth={1.5} className="mt-0.5 text-coffee shrink-0" />
                              <div>
                                <p className="font-medium text-espresso">{store.name}</p>
                                <p className="text-ink-muted">
                                  {store.address} · {store.plusCode}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 font-medium text-coffee sm:text-right">
                              {store.city} stock · Call store to confirm size
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-ink-secondary leading-relaxed">
                          Available online only — ships nationwide via Speedaf and worldwide via DHL.
                        </p>
                      )}
                      <Link
                        href="/stores"
                        className="inline-flex min-h-[44px] lg:min-h-0 lg:pt-1 items-center font-medium text-espresso underline underline-offset-4 hover:text-coffee"
                      >
                        See store locations
                      </Link>
                    </div>
                  );
                })(),
              },
              {
                id: "returns",
                title: "Returns",
                content: (
                  <p className="text-sm text-ink-secondary leading-relaxed tabular-nums">
                    Return or exchange unworn slippers within 14 days inside My SLIDESOL.
                  </p>
                ),
              },
            ].map((tab) => {
              const isOpen = openAccordion === tab.id;
              const panelId = `pdp-accordion-${tab.id}`;
              return (
                <div key={tab.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenAccordion(isOpen ? "" : tab.id)}
                    className="flex min-h-[48px] w-full items-center justify-between py-3.5 text-left text-sm font-medium text-espresso"
                  >
                    <span>{tab.title}</span>
                    <ChevronDown
                      size={16}
                      strokeWidth={1.5}
                      className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div id={panelId} className="pb-5">
                      {tab.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Per-Product Customer Reviews & Ratings */}
      <ProductReviews productCode={product.productCode} productName={product.name} />

      {/* Recently Viewed (from localStorage) */}
      {recentExcludingCurrent.length > 0 && (
        <section className="mt-16 sm:mt-24 border-t border-hairline pt-12 sm:pt-16">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-serif text-2xl sm:text-3xl font-light text-espresso">
              Recently viewed
            </h2>
            {recentExcludingCurrent.length > 1 && (
              <span className="text-[11px] font-medium text-ink-muted sm:hidden">
                Swipe →
              </span>
            )}
          </div>
          <div className="no-scrollbar mt-6 -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scroll-pl-4 sm:mt-8 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5">
            {recentExcludingCurrent.slice(0, 5).map((item) => (
              <Link
                key={item.slug}
                href={`/product/${item.slug}`}
                className="group block w-[54%] min-w-[168px] max-w-[210px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none"
              >
                <div className="relative aspect-[3/4] border border-hairline bg-studio overflow-hidden">
                  <Image
                    src={resolveImageSrc(item.image)}
                    alt={item.name}
                    fill
                    sizes="(max-width: 640px) 54vw, (max-width: 1024px) 33vw, 20vw"
                    onError={() => markImageFailed(item.image)}
                    className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                  />
                </div>
                <p className="mt-3 text-sm font-medium text-espresso truncate group-hover:text-coffee">
                  {item.name}
                </p>
                <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                  {formatMoney(item.priceGHS, currency)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 sm:mt-24 border-t border-hairline pt-12 sm:pt-16">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-serif text-2xl sm:text-3xl font-light text-espresso">
              You may also like
            </h2>
            {relatedProducts.length > 1 && (
              <span className="text-[11px] font-medium text-ink-muted sm:hidden">
                Swipe →
              </span>
            )}
          </div>
          <div className="no-scrollbar mt-6 -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scroll-pl-4 sm:mt-8 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-14 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
            {relatedProducts.slice(0, 4).map((p) => (
              <div
                key={p._id}
                className="w-[66%] min-w-[215px] max-w-[270px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none"
              >
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Size & Camera Foot-Measuring Guide Modal */}
      {sizeGuideOpen && (
        <div
          ref={sizeGuideDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-guide-title"
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 focus:outline-none"
        >
          <div
            onClick={closeSizeGuide}
            aria-hidden="true"
            className="absolute inset-0 bg-espresso/50"
          />
          <div className="relative z-10 max-h-[92dvh] w-full max-w-4xl overflow-y-auto border border-hairline bg-alabaster p-5 sm:p-8">
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-4">
              <div>
                <p className="text-xs text-ink-muted">SLIDESOL Fit Studio</p>
                <h2
                  id="size-guide-title"
                  className="mt-1 font-serif text-xl sm:text-2xl font-normal text-espresso"
                >
                  Foot size scanner &amp; sizing guide
                </h2>
              </div>
              <button
                type="button"
                onClick={closeSizeGuide}
                aria-label="Close size guide"
                className="flex h-11 w-11 -mr-2 -mt-1 shrink-0 items-center justify-center text-espresso hover:opacity-70"
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Sizing guide views"
              className="mt-4 flex flex-wrap gap-2 border-b border-hairline pb-4"
            >
              <button
                id="size-guide-tab-scan"
                type="button"
                role="tab"
                aria-selected={sizeGuideTab === "scan"}
                aria-controls="size-guide-panel-scan"
                onClick={() => setSizeGuideTab("scan")}
                className={`inline-flex h-11 items-center gap-2 border px-4 text-xs font-medium transition-colors duration-150 ${
                  sizeGuideTab === "scan"
                    ? "border-espresso bg-espresso text-alabaster"
                    : "border-hairline bg-studio text-espresso hover:border-espresso"
                }`}
              >
                <Camera size={16} strokeWidth={1.5} />
                <span>Scan foot with camera</span>
              </button>
              <button
                id="size-guide-tab-chart"
                type="button"
                role="tab"
                aria-selected={sizeGuideTab === "chart"}
                aria-controls="size-guide-panel-chart"
                onClick={() => setSizeGuideTab("chart")}
                className={`inline-flex h-11 items-center gap-2 border px-4 text-xs font-medium transition-colors duration-150 ${
                  sizeGuideTab === "chart"
                    ? "border-espresso bg-espresso text-alabaster"
                    : "border-hairline bg-studio text-espresso hover:border-espresso"
                }`}
              >
                <Ruler size={16} strokeWidth={1.5} />
                <span>EU / US / CM chart</span>
              </button>
            </div>

            {sizeGuideTab === "scan" ? (
              <div
                id="size-guide-panel-scan"
                role="tabpanel"
                aria-labelledby="size-guide-tab-scan"
                className="mt-5 space-y-4"
              >
                {scanUnavailableNotice && (
                  <div
                    role="alert"
                    className="border border-coffee/50 bg-beige/60 p-4 text-xs text-espresso space-y-2"
                  >
                    <p className="font-medium">{scanUnavailableNotice.message}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`/collections/all?size=${encodeURIComponent(scanUnavailableNotice.euSize)}`}
                        onClick={() => setSizeGuideOpen(false)}
                        className="inline-flex min-h-[44px] items-center font-medium text-coffee underline underline-offset-2"
                      >
                        Browse EU {scanUnavailableNotice.euSize}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setScanUnavailableNotice(null)}
                        className="inline-flex min-h-[44px] items-center px-2 text-ink-secondary hover:text-espresso"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
                <FootScanner
                  compact
                  availableSizes={availableSizes}
                  onSwitchColorway={(euSize) => {
                    const otherIdx = product.variants.findIndex(
                      (v, idx) =>
                        idx !== selectedColorIndex &&
                        v.sizes.some((s) => s.size === euSize && s.stock > 0)
                    );
                    if (otherIdx !== -1) {
                      setSelectedColorIndex(otherIdx);
                      setSelectedSize(euSize);
                      setScanUnavailableNotice(null);
                      setColorwaySwitchNotice(
                        `Switched to ${product.variants[otherIdx].colorName} where EU ${euSize} is in stock.`
                      );
                      setSizeGuideOpen(false);
                      return true;
                    }
                    return false;
                  }}
                  onApplySize={(euSize) => {
                    const availableInCurrent = currentVariant?.sizes.some(
                      (s) => s.size === euSize && s.stock > 0
                    );
                    if (availableInCurrent) {
                      setSelectedSize(euSize);
                      setScanUnavailableNotice(null);
                      setColorwaySwitchNotice("");
                      setSizeGuideOpen(false);
                      return;
                    }

                    const otherIdx = product.variants.findIndex(
                      (v, idx) =>
                        idx !== selectedColorIndex &&
                        v.sizes.some((s) => s.size === euSize && s.stock > 0)
                    );
                    if (otherIdx !== -1) {
                      setSelectedColorIndex(otherIdx);
                      setSelectedSize(euSize);
                      setScanUnavailableNotice(null);
                      setColorwaySwitchNotice(
                        `Switched to ${product.variants[otherIdx].colorName} where EU ${euSize} is in stock.`
                      );
                      setSizeGuideOpen(false);
                      return;
                    }

                    setScanUnavailableNotice({
                      euSize,
                      message: `EU ${euSize} is currently out of stock across all colorways of ${product.name}. Your current selection was not changed.`,
                    });
                  }}
                />
              </div>
            ) : (
              <div
                id="size-guide-panel-chart"
                role="tabpanel"
                aria-labelledby="size-guide-tab-chart"
              >
                <div className="mt-5 grid grid-cols-1 gap-4 bg-beige/45 p-5 text-xs leading-relaxed text-ink-secondary sm:grid-cols-3">
                  <div>
                    <p className="font-medium text-espresso">1. Stand on paper</p>
                    <p className="mt-1">
                      Stand barefoot with your heel against a wall.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-espresso">2. Measure in cm</p>
                    <p className="mt-1">
                      Measure from your heel to your longest toe.
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-espresso">3. Between sizes</p>
                    <p className="mt-1">
                      Choose the larger EU size for comfort.
                    </p>
                  </div>
                </div>

                <div className="mt-6 overflow-x-auto">
                  <table className="w-full min-w-[440px] border-collapse text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-hairline text-ink-muted">
                        <th className="py-2.5 pr-4 font-medium whitespace-nowrap">EU</th>
                        <th className="py-2.5 pr-4 font-medium whitespace-nowrap">US Women</th>
                        <th className="py-2.5 pr-4 font-medium whitespace-nowrap">US Men</th>
                        <th className="py-2.5 pr-4 font-medium whitespace-nowrap">UK</th>
                        <th className="py-2.5 font-medium whitespace-nowrap">Foot length (CM)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {SITE_CONFIG.sizeChart.map((row) => (
                        <tr key={row.eu} className="hover:bg-beige/30">
                          <td className="py-2.5 pr-4 font-medium text-espresso whitespace-nowrap">{row.eu}</td>
                          <td className="py-2.5 pr-4 text-ink-secondary whitespace-nowrap">{row.usWomen}</td>
                          <td className="py-2.5 pr-4 text-ink-secondary whitespace-nowrap">{row.usMen}</td>
                          <td className="py-2.5 pr-4 text-ink-secondary whitespace-nowrap">{row.uk}</td>
                          <td className="py-2.5 text-espresso whitespace-nowrap">{row.cm} cm</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Full-Screen Leather Lightbox */}
      {lightboxOpen && (
        <div
          ref={lightboxDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} full-screen leather gallery`}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex flex-col bg-white focus:outline-none"
        >
          {/* Top Bar */}
          <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-hairline px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3 text-xs">
              <span className="font-medium tracking-[0.1em] text-ink-muted uppercase tabular-nums shrink-0">
                {product.productCode}
              </span>
              <span className="hidden sm:inline text-hairline">|</span>
              <span className="hidden sm:inline truncate text-espresso font-medium">
                {currentVariant?.colorName}
              </span>
              <span className="hidden md:inline text-ink-muted">
                · {lightboxAngleObj.label}
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <span
                aria-live="polite"
                className="text-xs font-medium text-ink-secondary tabular-nums px-1"
              >
                {lightboxIndex + 1} / {angles.length}
              </span>
              <button
                type="button"
                onClick={toggleLightboxZoom}
                aria-label={zoomScale > 1.05 ? "Reset zoom to 1x" : "Zoom in to 2x"}
                className="inline-flex h-11 items-center gap-1.5 border border-hairline bg-white px-2.5 sm:px-3 text-xs font-medium text-espresso tabular-nums hover:border-espresso transition-colors duration-150"
              >
                {zoomScale > 1.05 ? (
                  <ZoomOut size={16} strokeWidth={1.5} />
                ) : (
                  <ZoomIn size={16} strokeWidth={1.5} />
                )}
                <span>{zoomScale.toFixed(zoomScale % 1 === 0 ? 0 : 1)}×</span>
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="Close lightbox"
                className="inline-flex h-11 items-center gap-1.5 border border-espresso bg-white px-2.5 sm:px-3.5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150"
              >
                <X size={16} strokeWidth={1.5} />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Interactive Zoom & Pan Stage */}
          <div className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden bg-white">
            <div
              ref={lightboxStageRef}
              onPointerDown={handleLightboxPointerDown}
              onPointerMove={handleLightboxPointerMove}
              onPointerUp={handleLightboxPointerUp}
              onPointerCancel={handleLightboxPointerUp}
              className={`relative h-full w-full select-none touch-none overflow-hidden flex items-center justify-center ${
                zoomScale > 1.05
                  ? isDraggingPan
                    ? "cursor-grabbing"
                    : "cursor-grab"
                  : "cursor-zoom-in"
              }`}
            >
              <div
                style={{
                  transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                }}
                className={`relative h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[960px] will-change-transform ${
                  isDraggingPan ? "" : "transition-transform duration-200 ease-editorial"
                }`}
              >
                <Image
                  src={resolveImageSrc(lightboxAngleObj.src)}
                  alt={`${product.name} — ${currentVariant?.colorName ? `${currentVariant.colorName} ` : ""}${lightboxAngleObj.label}`}
                  fill
                  priority
                  draggable={false}
                  sizes="100vw"
                  onError={() => markImageFailed(lightboxAngleObj.src)}
                  className="object-contain pointer-events-none select-none"
                />
              </div>
            </div>

            {angles.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepLightbox(-1)}
                  aria-label="Previous view"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center border border-hairline bg-white/95 text-espresso hover:border-espresso transition-colors duration-150"
                >
                  <ChevronLeft size={18} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => stepLightbox(1)}
                  aria-label="Next view"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center border border-hairline bg-white/95 text-espresso hover:border-espresso transition-colors duration-150"
                >
                  <ChevronRight size={18} strokeWidth={1.5} />
                </button>
              </>
            )}
          </div>

          {/* Bottom Angle Strip */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-hairline px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
            <p className="text-[11px] text-ink-muted hidden sm:block">
              Tap or scroll to zoom · Drag to pan
            </p>
            <div className="flex flex-wrap items-center gap-2 mx-auto sm:mx-0">
              {angles.map((angle, idx) => (
                <button
                  key={`lb-${selectedColorIndex}-${angle.key}`}
                  type="button"
                  aria-pressed={lightboxIndex === idx}
                  onClick={() => {
                    setLightboxIndex(idx);
                    resetLightboxZoom();
                  }}
                  className={`h-11 sm:h-9 border px-3 text-xs font-medium transition-colors duration-150 ${
                    lightboxIndex === idx
                      ? "border-espresso bg-espresso text-alabaster"
                      : "border-hairline bg-white text-ink-secondary hover:border-espresso hover:text-espresso"
                  }`}
                >
                  {angle.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Mobile PDP Buy Bar (< 1024px) */}
      {showStickyBuyBar && !sizeGuideOpen && !lightboxOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-alabaster px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <div className="min-w-0 tabular-nums">
              <p className="text-xs text-ink-muted truncate">
                {selectedSize ? `EU ${selectedSize}` : currentVariant?.colorName}
              </p>
              <p className="text-sm font-medium text-espresso">
                {formatMoney(product.priceGHS, currency)}
              </p>
            </div>
            <button
              type="button"
              disabled={currentStock <= 0}
              onClick={handleAddToBag}
              className="flex h-11 min-w-[148px] shrink-0 items-center justify-center gap-2 bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-espresso"
            >
              {currentStock <= 0 ? (
                <span>Sold out</span>
              ) : addedNotice ? (
                <>
                  <Check size={16} strokeWidth={1.5} />
                  <span>Added to bag</span>
                </>
              ) : (
                <span>Add to bag</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
