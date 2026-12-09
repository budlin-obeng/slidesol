import type { Metadata } from "next";
import Link from "next/link";
import {
  ClerkSignInBox,
  ClerkSignedOutOnly,
} from "@/components/providers/ClerkWrapper";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to your SLIDESOL account to view orders, saved addresses, and your wishlist.",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <section className="mx-auto flex min-h-[75vh] max-w-[1440px] flex-col items-center justify-center px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
      <ClerkSignedOutOnly>
        <div className="mb-8 text-center">
          <p className="text-xs font-medium text-ink-muted">Client account</p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-espresso sm:text-4xl">
            Sign in to SLIDESOL
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            View your orders, addresses, and wishlist
          </p>
        </div>
      </ClerkSignedOutOnly>

      <div className="flex w-full justify-center">
        <ClerkSignInBox routing="path" path="/sign-in" />
      </div>

      <ClerkSignedOutOnly>
        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-ink-muted">
          <span>New to SLIDESOL?</span>
          <Link
            href="/sign-up"
            className="inline-flex min-h-11 items-center font-medium text-coffee underline underline-offset-4 transition-colors duration-150 hover:text-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Create an account
          </Link>
        </p>
      </ClerkSignedOutOnly>
    </section>
  );
}
