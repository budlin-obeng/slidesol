import type { Metadata } from "next";
import Link from "next/link";
import {
  ClerkSignUpBox,
  ClerkSignedOutOnly,
} from "@/components/providers/ClerkWrapper";

export const metadata: Metadata = {
  title: "Create account",
  description:
    "Create a SLIDESOL account to save your delivery addresses, track orders, and manage your wishlist.",
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return (
    <section className="mx-auto flex min-h-[75vh] max-w-[1440px] flex-col items-center justify-center px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
      <ClerkSignedOutOnly>
        <div className="mb-8 text-center">
          <p className="text-xs font-medium text-ink-muted">Client account</p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-espresso sm:text-4xl">
            Create your SLIDESOL account
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Save addresses, track orders, and keep a wishlist
          </p>
        </div>
      </ClerkSignedOutOnly>

      <div className="flex w-full justify-center">
        <ClerkSignUpBox routing="path" path="/sign-up" />
      </div>

      <ClerkSignedOutOnly>
        <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-ink-muted">
          <span>Already have an account?</span>
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center font-medium text-coffee underline underline-offset-4 transition-colors duration-150 hover:text-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            Sign in
          </Link>
        </p>
      </ClerkSignedOutOnly>
    </section>
  );
}
