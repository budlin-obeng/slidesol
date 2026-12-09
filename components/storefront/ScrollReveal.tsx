"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ScrollRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

export function ScrollReveal({
  children,
  delay = 0,
  className = "",
}: ScrollRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [revealed, setRevealed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const desktop = window.matchMedia("(min-width: 768px)").matches;
    setIsDesktop(desktop);

    // On mobile/Android (< 768px), reduced motion, or unsupported IO, stay immediately visible
    if (!desktop || prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) {
      setRevealed(true);
      return;
    }

    setRevealed(false);

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -32px 0px", threshold: 0.01 }
    );

    observer.observe(el);

    // Failsafe so no section is ever left offset if IntersectionObserver fails to fire
    const timer = window.setTimeout(() => {
      setRevealed(true);
      observer.disconnect();
    }, 900);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [prefersReducedMotion]);

  // Mobile (< 768px), SSR, and reduced-motion always render immediately visible at opacity: 1
  if (prefersReducedMotion || !isDesktop) {
    return (
      <div ref={ref} className={className} style={{ opacity: 1 }}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={revealed ? { opacity: 1, y: 0 } : { opacity: 1, y: 12 }}
      transition={{ duration: 0.45, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
