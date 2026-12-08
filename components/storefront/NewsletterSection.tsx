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
        setMessage(data.error || "Please enter a valid email address.");
        return;
      }
      setStatus("done");
      setEmail("");
      setMessage("You are on the SLIDESOL dispatch list for private drops and seasonal releases.");
    } catch {
      setStatus("error");
      setMessage("Unable to subscribe right now. Please try again shortly.");
    }
  }

  return (
    <section className="border-t border-hairline bg-beige/55">
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-24">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-ink-muted">Private dispatch</p>
            <h2 className="mt-3 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
              Receive early access to small-batch slipper editions
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-secondary">
              New imported editions, seasonal restock notices, and birthday member privileges delivered quietly to your inbox.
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
                className="h-12 min-w-0 flex-1 border border-hairline bg-studio px-4 text-sm text-espresso placeholder:text-ink-muted focus:border-espresso focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "submitting"}
                className="h-12 w-full sm:w-auto shrink-0 bg-espresso px-7 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {status === "submitting" ? "Joining" : "Subscribe"}
              </button>
            </form>
            {message && (
              <p
                role={status === "error" ? "alert" : "status"}
                aria-live="polite"
                className={`mt-3 text-xs ${
                  status === "error" ? "text-red-700" : "text-coffee"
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
