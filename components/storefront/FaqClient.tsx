"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FAQ_CATEGORIES, FAQ_ITEMS, type FaqItem } from "@/lib/faq-data";

export function FaqClient() {
  const [activeCategory, setActiveCategory] = useState<FaqItem["category"] | "All">(
    "All"
  );
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0]?.id || "");

  const visible =
    activeCategory === "All"
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.category === activeCategory);

  return (
    <div>
      <div className="flex flex-wrap gap-2 pb-6 border-b border-hairline" role="group" aria-label="Filter questions by category">
        {(["All", ...FAQ_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={activeCategory === cat}
            onClick={() => setActiveCategory(cat)}
            className={`h-11 border px-4 text-xs font-medium transition-colors duration-150 ${
              activeCategory === cat
                ? "border-espresso bg-espresso text-alabaster"
                : "border-hairline bg-studio text-espresso hover:border-espresso"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="divide-y divide-hairline border-b border-hairline">
        {visible.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `faq-panel-${item.id}`;
          return (
            <div key={item.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? "" : item.id)}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left"
              >
                <div>
                  <span className="text-[11px] font-medium text-ink-muted">
                    {item.category}
                  </span>
                  <p className="mt-0.5 text-sm sm:text-base font-medium text-espresso">
                    {item.question}
                  </p>
                </div>
                <ChevronDown
                  size={16}
                  strokeWidth={1.5}
                  className={`shrink-0 text-ink-muted transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {isOpen && (
                <p id={panelId} className="pb-5 pr-6 text-sm leading-relaxed text-ink-secondary">
                  {item.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
