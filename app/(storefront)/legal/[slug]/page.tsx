import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LEGAL_DOCUMENTS, LEGAL_SLUGS } from "@/lib/legal-content";
import { SITE_CONFIG } from "@/lib/site-config";

export function generateStaticParams() {
  return LEGAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = LEGAL_DOCUMENTS[slug];
  if (!doc) {
    return {
      title: "Not found",
      robots: { index: false, follow: false },
    };
  }
  const canonicalPath = `/legal/${encodeURIComponent(slug)}`;
  return {
    title: doc.title,
    description: doc.summary,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      siteName: "SLIDESOL",
      title: `${doc.title} | SLIDESOL`,
      description: doc.summary,
      url: `${SITE_CONFIG.url}${canonicalPath}`,
      images: [
        {
          url: "/images/editorial/hero-poster.jpg",
          alt: `${doc.title} — SLIDESOL`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${doc.title} | SLIDESOL`,
      description: doc.summary,
      images: ["/images/editorial/hero-poster.jpg"],
    },
  };
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = LEGAL_DOCUMENTS[slug];
  if (!doc) notFound();

  return (
    <div className="mx-auto max-w-[1120px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="grid grid-cols-1 gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
        <aside className="lg:col-span-3 lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-medium text-ink-muted mb-3 sm:mb-4">Legal &amp; Policies</p>
          <nav className="flex flex-wrap gap-2 lg:flex-col lg:gap-0 lg:space-y-1">
            {LEGAL_SLUGS.map((s) => {
              const item = LEGAL_DOCUMENTS[s];
              const active = s === slug;
              return (
                <Link
                  key={s}
                  href={`/legal/${s}`}
                  className={`inline-flex min-h-[38px] items-center border px-3 py-1.5 text-xs transition-colors duration-150 lg:block lg:min-h-0 lg:border-0 lg:px-0 lg:py-1.5 lg:text-sm ${
                    active
                      ? "border-espresso bg-espresso text-alabaster font-medium lg:bg-transparent lg:text-espresso lg:underline lg:underline-offset-4"
                      : "border-hairline bg-studio text-ink-secondary hover:border-espresso hover:text-espresso lg:bg-transparent"
                  }`}
                >
                  {item.title}
                </Link>
              );
            })}
          </nav>
        </aside>

        <article className="min-w-0 lg:col-span-9 border-t border-hairline pt-6 lg:border-t-0 lg:border-l lg:pl-12 lg:pt-0">
          <p className="text-xs text-ink-muted">Last updated: {doc.updatedAt}</p>
          <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
            {doc.title}
          </h1>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-ink-secondary">
            {doc.summary}
          </p>

          <div className="mt-8 sm:mt-10 space-y-8 border-t border-hairline pt-8">
            {doc.sections.map((sec) => (
              <section key={sec.heading} className="space-y-3">
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-espresso">
                  {sec.heading}
                </h2>
                {sec.body.map((paragraph, i) => (
                  <p key={i} className="text-sm leading-relaxed text-ink-secondary">
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
