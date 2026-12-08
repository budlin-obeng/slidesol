"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface HeroSlide {
  id: string;
  eyebrow: string;
  headline: string;
  body: string;
  image: string;
  alt: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  supportsVideo?: boolean;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "campaign",
    eyebrow: "International edit · Harmattan & Core",
    headline: "Sculpted slippers for unhurried ground",
    body: "Imported full-grain leather, brushed suede, and sculpted luxury slippers curated for warm-climate wear. Dispatched nationwide across Ghana via Speedaf and worldwide via DHL.",
    image: "/images/editorial/hero-poster.jpg",
    alt: "SLIDESOL Coffee Brown leather slippers on sunlit limestone steps",
    primaryCta: { label: "Explore new in", href: "/collections/new-in" },
    secondaryCta: { label: "View all slippers", href: "/collections/all" },
    supportsVideo: true,
  },
  {
    id: "harmattan",
    eyebrow: "Seasonal study · Coffee & dusty suede",
    headline: "Earth-toned silhouettes in quiet proportion",
    body: "Six signature slipper editions selected for breathable leather linings, contoured arch support, and effortless transition from Accra mornings to international evenings.",
    image: "/images/editorial/campaign-banner.jpg",
    alt: "SLIDESOL Harmattan Resort leather and suede slippers on architectural limestone",
    primaryCta: { label: "Shop Harmattan Resort", href: "/collections/harmattan-resort" },
    secondaryCta: { label: "Shop Atelier Core", href: "/collections/atelier-core" },
  },
  {
    id: "fit-studio",
    eyebrow: "SLIDESOL Fit Studio · Camera sizing",
    headline: "Measure your exact slipper size in seconds",
    body: "Use your phone camera with an A4 sheet or standard card to calculate your exact foot length in centimeters and shop your EU size with confidence.",
    image: "/images/editorial/atelier-story.jpg",
    alt: "SLIDESOL imported leather craftsmanship detail",
    primaryCta: { label: "Open foot size scanner", href: "/fit-finder" },
    secondaryCta: { label: "Ghana delivery guide", href: "/ghana-delivery" },
  },
];

export function HeroVideo({ hasHeroVideo = false }: { hasHeroVideo?: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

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

  return (
    <section
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setFocusPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setFocusPaused(false);
        }
      }}
      aria-roledescription="carousel"
      aria-label="SLIDESOL editorial showcase"
      className="relative flex min-h-[82svh] sm:min-h-[88svh] lg:h-[92svh] lg:min-h-[680px] w-full overflow-hidden bg-espresso text-alabaster"
    >
      {/* Background Slides with Smooth Crossfade & Subtle Slow Zoom */}
      <AnimatePresence mode="sync">
        <motion.div
          key={currentSlide.id}
          initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.9, ease: EASE }}
          className="absolute inset-0"
        >
          <Image
            src={currentSlide.image}
            alt={currentSlide.alt}
            fill
            priority={activeIndex === 0}
            sizes="100vw"
            className="object-cover object-center"
          />

          {currentSlide.supportsVideo && hasHeroVideo && !prefersReducedMotion && (
            <video
              autoPlay
              muted
              loop
              playsInline
              poster="/images/editorial/hero-poster.jpg"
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

      {/* Quiet Editorial Scrim for Contrast Across Aspect Ratios */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-espresso/85 via-espresso/50 to-espresso/25 lg:bg-gradient-to-r lg:from-espresso/80 lg:via-espresso/45 lg:to-espresso/15"
      />
      {/* Subtle Top-Edge Scrim so Transparent Header Controls Pass WCAG AA Contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-espresso/60 to-transparent"
      />

      {/* Hero Copy & Dual Actions */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-end px-4 pb-20 pt-24 sm:items-center sm:px-6 sm:pb-24 sm:pt-20 lg:px-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: EASE }}
            className="w-full max-w-xl"
          >
            <p className="text-xs font-medium text-beige/90">{currentSlide.eyebrow}</p>
            <h1 className="mt-3 sm:mt-4 font-serif text-4xl font-light leading-[1.06] tracking-[-0.02em] text-alabaster sm:text-5xl md:text-6xl lg:text-[72px]">
              {currentSlide.headline}
            </h1>
            <p className="mt-4 sm:mt-6 max-w-md text-sm sm:text-base leading-relaxed text-beige/90">
              {currentSlide.body}
            </p>
            <div className="mt-7 sm:mt-8 flex flex-col gap-3 min-[480px]:flex-row min-[480px]:flex-wrap min-[480px]:items-center sm:gap-4">
              <Link
                href={currentSlide.primaryCta.href}
                className="inline-flex h-12 w-full min-[480px]:w-auto items-center justify-center bg-alabaster px-7 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150"
              >
                {currentSlide.primaryCta.label}
              </Link>
              <Link
                href={currentSlide.secondaryCta.href}
                className="inline-flex h-12 w-full min-[480px]:w-auto items-center justify-center border border-alabaster/75 bg-espresso/20 px-7 text-sm font-medium text-alabaster hover:bg-alabaster/15 transition-colors duration-150"
              >
                {currentSlide.secondaryCta.label}
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimalist Carousel Navigation Dots & Controls */}
      <div className="absolute inset-x-0 bottom-4 sm:bottom-6 z-20 mx-auto flex max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-10">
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
                    active ? "w-10 bg-alabaster" : "w-3 bg-alabaster/45 hover:bg-alabaster/75"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setUserPaused((v) => !v)}
              aria-label={userPaused ? "Play slideshow" : "Pause slideshow"}
              aria-pressed={userPaused}
              className="flex h-11 w-11 items-center justify-center border border-alabaster/35 bg-espresso/30 text-alabaster hover:bg-espresso/60 transition-colors duration-150"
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
            className="flex h-11 w-11 items-center justify-center border border-alabaster/35 bg-espresso/30 text-alabaster hover:bg-espresso/60 transition-colors duration-150"
          >
            <ChevronLeft size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => stepSlide(1)}
            aria-label="Next slide"
            className="flex h-11 w-11 items-center justify-center border border-alabaster/35 bg-espresso/30 text-alabaster hover:bg-espresso/60 transition-colors duration-150"
          >
            <ChevronRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </section>
  );
}
