"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface HeroSlide {
  id: string;
  headline: string;
  body: string;
  desktopImage: string;
  mobileImage: string;
  desktopPosition?: string;
  mobilePosition?: string;
  alt: string;
  cta: { label: string; href: string };
  supportsVideo?: boolean;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "campaign",
    headline: "Luxury slippers",
    body: "Comfort made simple.",
    desktopImage: "/images/editorial/hero-poster.jpg",
    mobileImage: "/images/editorial/hero-mobile-1.jpg",
    desktopPosition: "object-center",
    mobilePosition: "object-[50%_42%]",
    alt: "SLIDESOL woven beige and coffee brown double-buckle slippers on sunlit travertine steps",
    cta: { label: "Shop now", href: "#available-slippers" },
    supportsVideo: true,
  },
  {
    id: "harmattan",
    headline: "Warm weather ease",
    body: "Soft leather and suede.",
    desktopImage: "/images/editorial/campaign-banner.jpg",
    mobileImage: "/images/editorial/hero-mobile-2.jpg",
    desktopPosition: "object-center",
    mobilePosition: "object-[50%_44%]",
    alt: "SLIDESOL coffee brown leather slippers on warm travertine stone",
    cta: { label: "Shop now", href: "#available-slippers" },
  },
  {
    id: "fit-studio",
    headline: "Find your fit",
    body: "Check your size in seconds.",
    desktopImage: "/images/editorial/hero-desktop-3.jpg",
    mobileImage: "/images/editorial/hero-mobile-3.jpg",
    desktopPosition: "object-[65%_50%]",
    mobilePosition: "object-[50%_42%]",
    alt: "SLIDESOL dusty brown suede slippers on warm matte limestone",
    cta: { label: "Check size", href: "/fit-finder" },
  },
];

export function HeroVideo({ hasHeroVideo = false }: { hasHeroVideo?: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const isPaused = Boolean(prefersReducedMotion || hoverPaused || focusPaused || userPaused);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [isPaused]);

  const currentSlide = HERO_SLIDES[activeIndex];

  function stepSlide(delta: number) {
    setActiveIndex((prev) => (prev + delta + HERO_SLIDES.length) % HERO_SLIDES.length);
  }

  function handleTouchStart(e: React.TouchEvent<HTMLElement>) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
      stepSlide(dx < 0 ? 1 : -1);
    }
  }

  return (
    <section
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onFocusCapture={() => setFocusPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setFocusPaused(false);
        }
      }}
      aria-roledescription="carousel"
      aria-label="SLIDESOL showcase"
      className="relative flex h-[68svh] min-h-[480px] max-h-[640px] sm:h-[78svh] sm:max-h-none lg:h-[86svh] lg:min-h-[620px] w-full overflow-hidden bg-[#1F1814] text-[#FAF8F5]"
    >
      {/* Background Slides (Art-directed 9:16 mobile portrait + 16:9 desktop landscape) */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={currentSlide.id}
          initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.85, ease: EASE }}
          className="absolute inset-0"
        >
          {/* Mobile Portrait Art Direction (< 768px) */}
          <Image
            src={currentSlide.mobileImage}
            alt={currentSlide.alt}
            fill
            priority={activeIndex === 0}
            sizes="100vw"
            className={`object-cover md:hidden ${currentSlide.mobilePosition || "object-center"}`}
          />

          {/* Tablet & Desktop Landscape Art Direction (>= 768px) */}
          <Image
            src={currentSlide.desktopImage}
            alt={currentSlide.alt}
            fill
            priority={activeIndex === 0}
            sizes="100vw"
            className={`hidden object-cover md:block ${currentSlide.desktopPosition || "object-center"}`}
          />

          {currentSlide.supportsVideo && hasHeroVideo && !prefersReducedMotion && (
            <video
              autoPlay
              muted
              loop
              playsInline
              poster={currentSlide.desktopImage}
              onCanPlay={() => setVideoReady(true)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-editorial ${
                videoReady ? "opacity-100" : "opacity-0"
              }`}
            >
              <source src="/videos/hero.mp4" type="video/mp4" />
            </video>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Subtle Warm Bottom-Third Veil: Preserves Sunlit Travertine Photography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(31, 24, 20, 0.36) 0%, rgba(31, 24, 20, 0) 26%, rgba(31, 24, 20, 0.04) 60%, rgba(31, 24, 20, 0.52) 100%)",
        }}
      />
      {/* Top-Edge Veil so Header Icons Stay Clear */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20"
        style={{
          background:
            "linear-gradient(to bottom, rgba(31, 24, 20, 0.42) 0%, rgba(31, 24, 20, 0) 100%)",
        }}
      />

      {/* Simple, Uncluttered Hero Copy & Single Primary Action */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-end px-6 pb-20 pt-28 sm:items-center sm:px-8 sm:pb-24 sm:pt-24 lg:px-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentSlide.id}
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.4, ease: EASE }}
            className="w-full max-w-lg"
          >
            <h1 className="font-serif text-4xl font-light leading-[1.06] tracking-[-0.02em] text-[#FAF8F5] sm:text-5xl md:text-6xl lg:text-[72px]">
              {currentSlide.headline}
            </h1>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-[#EAE0D5]">
              {currentSlide.body}
            </p>
            <div className="mt-8">
              <Link
                href={currentSlide.cta.href}
                className="inline-flex h-12 min-w-[164px] items-center justify-center bg-[#FAF8F5] px-8 text-sm font-medium text-[#1F1814] hover:bg-[#EAE0D5] transition-colors duration-150"
              >
                {currentSlide.cta.label}
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimalist Carousel Controls */}
      <div className="absolute inset-x-0 bottom-4 sm:bottom-6 z-20 mx-auto flex max-w-[1440px] items-center justify-between px-6 sm:px-8 lg:px-10">
        <div className="flex items-center -ml-2" role="tablist" aria-label="Hero slides">
          {HERO_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Show slide ${idx + 1}: ${slide.headline}`}
                onClick={() => setActiveIndex(idx)}
                className="flex h-11 min-w-[44px] items-center justify-center px-1.5"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 transition-[width,background-color] duration-300 ease-editorial ${
                    active ? "w-10" : "w-3"
                  }`}
                  style={{
                    backgroundColor: active
                      ? "#FAF8F5"
                      : "rgba(250, 248, 245, 0.5)",
                  }}
                />
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2">
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setUserPaused((v) => !v)}
              aria-label={userPaused ? "Play slideshow" : "Pause slideshow"}
              aria-pressed={userPaused}
              style={{
                backgroundColor: "rgba(31, 24, 20, 0.55)",
                borderColor: "rgba(250, 248, 245, 0.45)",
              }}
              className="flex h-11 w-11 items-center justify-center border text-[#FAF8F5] hover:opacity-85 transition-opacity duration-150"
            >
              {userPaused ? (
                <Play size={16} strokeWidth={1.5} />
              ) : (
                <Pause size={16} strokeWidth={1.5} />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => stepSlide(-1)}
            aria-label="Previous slide"
            style={{
              backgroundColor: "rgba(31, 24, 20, 0.55)",
              borderColor: "rgba(250, 248, 245, 0.45)",
            }}
            className="flex h-11 w-11 items-center justify-center border text-[#FAF8F5] hover:opacity-85 transition-opacity duration-150"
          >
            <ChevronLeft size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => stepSlide(1)}
            aria-label="Next slide"
            style={{
              backgroundColor: "rgba(31, 24, 20, 0.55)",
              borderColor: "rgba(250, 248, 245, 0.45)",
            }}
            className="flex h-11 w-11 items-center justify-center border text-[#FAF8F5] hover:opacity-85 transition-opacity duration-150"
          >
            <ChevronRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </section>
  );
}
