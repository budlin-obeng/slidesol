"use client";

import React, { useState } from "react";

export function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("submitting");
    setMessage("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || "Please enter a valid email.");
        return;
      }
      setStatus("done");
      setEmail("");
      setMessage("You are subscribed.");
    } catch {
      setStatus("error");
      setMessage("Could not subscribe. Try again.");
    }
  }

  return (
    <section className="border-t border-hairline bg-[#F3ECE4] text-espresso">
      <div className="mx-auto max-w-[1440px] px-6 py-16 sm:px-8 sm:py-24 lg:px-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <h2 className="font-serif text-3xl font-normal text-espresso sm:text-4xl">
              Stay updated
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-ink-secondary">
              New arrivals and offers.
            </p>
          </div>

          <div className="lg:col-span-6">
            <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="h-12 min-h-[48px] w-full min-w-0 flex-none sm:flex-1 border border-hairline bg-studio px-4 text-base sm:text-sm text-espresso placeholder:text-ink-muted focus:border-espresso focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "submitting"}
                className="h-12 min-h-[48px] w-full sm:w-auto shrink-0 bg-espresso px-8 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {status === "submitting" ? "Joining" : "Subscribe"}
              </button>
            </form>
            {message && (
              <p
                role={status === "error" ? "alert" : "status"}
                aria-live="polite"
                className={`mt-3 text-xs ${
                  status === "error" ? "text-[#9B2C2C]" : "text-coffee"
                }`}
              >
                {message}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
