"use client";

import React, { useEffect, useState } from "react";
import { Star } from "lucide-react";

interface ProductReviewItem {
  _id: string;
  productCode: string;
  authorName: string;
  location: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export function ProductReviews({
  productCode,
  productName,
}: {
  productCode: string;
  productName: string;
}) {
  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [authorName, setAuthorName] = useState("");
  const [location, setLocation] = useState("Accra, Ghana");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reviews?productCode=${encodeURIComponent(productCode)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setReviews(data.reviews || []);
          setAverageRating(data.averageRating || 0);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productCode,
          authorName,
          location,
          rating,
          title,
          comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Unable to submit review right now.",
        });
        return;
      }

      const nextReviews = [data.review, ...reviews];
      setReviews(nextReviews);
      const nextAvg = Number(
        (
          nextReviews.reduce((s, r) => s + r.rating, 0) / nextReviews.length
        ).toFixed(1)
      );
      setAverageRating(nextAvg);
      setAuthorName("");
      setTitle("");
      setComment("");
      setRating(5);
      setShowForm(false);
      setFeedback({ type: "ok", text: "Thank you — your review has been published." });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while publishing review. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-16 sm:mt-24 border-t border-hairline pt-12 sm:pt-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="text-xs font-medium text-ink-muted">Client impressions</p>
          <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-normal text-espresso">
            Reviews &amp; ratings
          </h2>
          {reviews.length > 0 && (
            <div className="mt-2 flex items-center gap-2 text-xs text-ink-secondary tabular-nums">
              <span
                role="img"
                aria-label={`${averageRating.toFixed(1)} out of 5 stars`}
                className="inline-flex items-center gap-0.5 text-coffee"
              >
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className={
                      i < Math.round(averageRating)
                        ? "fill-coffee text-coffee"
                        : "text-hairline"
                    }
                  />
                ))}
              </span>
              <span className="font-medium text-espresso">{averageRating.toFixed(1)}</span>
              <span>
                ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-expanded={showForm}
          onClick={() => {
            setShowForm((v) => !v);
            setFeedback(null);
          }}
          className="h-11 border border-espresso bg-alabaster px-5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 self-start sm:self-auto"
        >
          {showForm ? "Cancel" : "Write a review"}
        </button>
      </div>

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`mt-4 text-xs ${
            feedback.type === "error" ? "text-red-700" : "text-coffee"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 border border-hairline bg-studio p-5 sm:p-6 space-y-4 max-w-2xl"
        >
          <p className="text-sm font-medium text-espresso">
            Review {productName} ({productCode})
          </p>

          <div>
            <span className="block text-xs text-ink-muted mb-1">Rating</span>
            <div className="flex items-center -ml-2" role="group" aria-label="Select star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-pressed={star === rating}
                  aria-label={`Rate ${star} out of 5`}
                  className="flex h-11 w-11 items-center justify-center"
                >
                  <Star
                    size={18}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className={
                      star <= rating ? "fill-coffee text-coffee" : "text-hairline"
                    }
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="review-author-name" className="block text-xs text-ink-muted mb-1">
                Your name
              </label>
              <input
                id="review-author-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Abena Mensah"
                className="h-11 w-full border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="review-location" className="block text-xs text-ink-muted mb-1">
                City / Country
              </label>
              <input
                id="review-location"
                type="text"
                maxLength={80}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Accra, Ghana"
                className="h-11 w-full border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="review-title" className="block text-xs text-ink-muted mb-1">
              Headline (optional)
            </label>
            <input
              id="review-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="True to EU size, supple leather"
              className="h-11 w-full border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="review-comment" className="block text-xs text-ink-muted mb-1">
              Your review
            </label>
            <textarea
              id="review-comment"
              required
              minLength={8}
              maxLength={1000}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share fit, leather feel, and delivery impressions..."
              className="w-full border border-hairline bg-alabaster p-3 text-sm text-espresso focus:border-espresso focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-11 bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? "Publishing..." : "Publish review"}
          </button>
        </form>
      )}

      {loading ? (
        <div
          aria-label="Loading reviews"
          className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="border border-hairline bg-studio p-5 sm:p-6 space-y-4 min-h-[180px]"
            >
              <div className="h-4 w-24 bg-beige/70" />
              <div className="space-y-2">
                <div className="h-3.5 w-full bg-beige/55" />
                <div className="h-3.5 w-5/6 bg-beige/55" />
                <div className="h-3.5 w-2/3 bg-beige/45" />
              </div>
              <div className="pt-3 border-t border-hairline space-y-1.5">
                <div className="h-3 w-28 bg-beige/65" />
                <div className="h-3 w-20 bg-beige/45" />
              </div>
            </div>
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <p className="mt-6 text-sm text-ink-secondary">
          No reviews yet for {productName}. Share your impressions on fit and finish.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {reviews.map((rev) => (
            <article
              key={rev._id}
              className="flex flex-col justify-between border border-hairline bg-studio p-5 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
                  <span
                    role="img"
                    aria-label={`${rev.rating} out of 5 stars`}
                    className="inline-flex items-center gap-0.5 text-coffee"
                  >
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        size={16}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className={
                          i < rev.rating ? "fill-coffee text-coffee" : "text-hairline"
                        }
                      />
                    ))}
                  </span>
                  {rev.verifiedPurchase && (
                    <span className="text-[11px] font-medium text-coffee">
                      Verified buyer
                    </span>
                  )}
                </div>
                {rev.title && (
                  <p className="mt-3 text-sm font-medium text-espresso">{rev.title}</p>
                )}
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>
              <div className="mt-5 border-t border-hairline pt-3 text-xs">
                <p className="font-medium text-espresso">{rev.authorName}</p>
                <p className="text-ink-muted">{rev.location}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
