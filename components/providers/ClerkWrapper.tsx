"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ClerkProvider,
  Show,
  SignIn,
  SignUp,
  UserButton,
  useClerk,
} from "@clerk/nextjs";
import { LogOut } from "lucide-react";

const CLERK_PUBLISHABLE_KEY = (
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || ""
).trim();

const IS_DEV = process.env.NODE_ENV === "development";

export function isClerkConfiguredClient(): boolean {
  return Boolean(CLERK_PUBLISHABLE_KEY && CLERK_PUBLISHABLE_KEY.startsWith("pk_"));
}

const SLIDESOL_CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "#6F4E37",
    colorText: "#1F1814",
    colorTextSecondary: "#5B4B40",
    colorBackground: "#FAF8F5",
    colorInputBackground: "#FAF8F5",
    colorInputText: "#1F1814",
    colorDanger: "#991B1B",
    borderRadius: "2px",
    fontFamily: "var(--font-jakarta), system-ui, -apple-system, sans-serif",
  },
  elements: {
    rootBox: "w-full max-w-md mx-auto",
    cardBox:
      "w-full max-w-full shadow-none border border-[#D8CFC4] rounded-[2px] bg-[#FFFFFF]",
    card: "bg-[#FFFFFF] shadow-none rounded-[2px] p-5 sm:p-8",
    headerTitle: "font-serif text-2xl font-light text-[#1F1814]",
    headerSubtitle: "text-sm text-[#5B4B40]",
    socialButtonsBlockButton:
      "h-11 rounded-[2px] border-[#D8CFC4] bg-[#FAF8F5] text-[#1F1814] hover:bg-[#EAE0D5] transition-colors shadow-none",
    formFieldLabel: "text-xs font-medium text-[#5B4B40]",
    formFieldInput:
      "h-11 rounded-[2px] border-[#D8CFC4] bg-[#FAF8F5] text-[#1F1814] focus:border-[#6F4E37] focus:ring-[#6F4E37] shadow-none",
    formButtonPrimary:
      "h-11 rounded-[2px] bg-[#1F1814] text-[#FAF8F5] hover:bg-[#6F4E37] transition-colors text-xs font-medium shadow-none",
    footer: "bg-none bg-[#FAF8F5] border-t border-[#D8CFC4]",
    footerActionLink: "text-[#6F4E37] hover:text-[#1F1814] font-medium",
    dividerLine: "bg-[#D8CFC4]",
    dividerText: "text-[#7A6A5E] text-xs",
    userButtonAvatarBox: "h-8 w-8 rounded-[2px] ring-1 ring-[#D8CFC4]",
    userButtonPopoverCard:
      "rounded-[2px] border border-[#D8CFC4] bg-[#FAF8F5] text-[#1F1814] shadow-none",
  },
};

export function ClerkWrapper({ children }: { children: React.ReactNode }) {
  if (!isClerkConfiguredClient()) {
    return <>{children}</>;
  }

  return (
    <ClerkProvider
      publishableKey={CLERK_PUBLISHABLE_KEY}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
      appearance={SLIDESOL_CLERK_APPEARANCE}
    >
      {children}
    </ClerkProvider>
  );
}

export function ClerkUserControl() {
  if (!isClerkConfiguredClient()) {
    return null;
  }

  return (
    <Show when="signed-in">
      <UserButton
        appearance={{
          elements: {
            avatarBox: "h-8 w-8 rounded-[2px] ring-1 ring-[#D8CFC4]",
          },
        }}
      />
    </Show>
  );
}

export function ClerkSignedOutOnly({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isClerkConfiguredClient()) {
    return <>{children}</>;
  }

  return <Show when="signed-out">{children}</Show>;
}

export interface ClerkSignOutButtonProps {
  onBeforeSignOut?: () => Promise<void> | void;
  redirectUrl?: string;
  className?: string;
  label?: string;
}

function ClerkSignOutInner({
  onBeforeSignOut,
  redirectUrl = "/account",
  className,
  label = "Sign out",
}: ClerkSignOutButtonProps) {
  const { signOut } = useClerk();
  const [signingOut, setSigningOut] = useState(false);

  async function handleClick() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (onBeforeSignOut) {
        await onBeforeSignOut();
      }
      await signOut({ redirectUrl });
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={handleClick}
      className={
        className ||
        "inline-flex h-11 items-center justify-center gap-2 rounded-[2px] border border-hairline bg-studio px-4 text-xs font-medium text-espresso transition-colors duration-150 hover:border-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
      }
    >
      <LogOut size={16} strokeWidth={1.5} />
      <span>{signingOut ? "Signing out..." : label}</span>
    </button>
  );
}

export function ClerkSignOutButton({
  onBeforeSignOut,
  redirectUrl = "/account",
  className,
  label = "Sign out",
}: ClerkSignOutButtonProps) {
  const [signingOut, setSigningOut] = useState(false);

  if (isClerkConfiguredClient()) {
    return (
      <ClerkSignOutInner
        onBeforeSignOut={onBeforeSignOut}
        redirectUrl={redirectUrl}
        className={className}
        label={label}
      />
    );
  }

  async function handleLocalClick() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (onBeforeSignOut) {
        await onBeforeSignOut();
      }
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={handleLocalClick}
      className={
        className ||
        "inline-flex h-11 items-center justify-center gap-2 rounded-[2px] border border-hairline bg-studio px-4 text-xs font-medium text-espresso transition-colors duration-150 hover:border-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
      }
    >
      <LogOut size={16} strokeWidth={1.5} />
      <span>{signingOut ? "Signing out..." : label}</span>
    </button>
  );
}

export interface ClerkAuthBoxProps {
  routing?: "path" | "hash";
  path?: string;
  fallbackRedirectUrl?: string;
}

function ClerkSignedInCard() {
  async function clearLocalCookie() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore network error
    }
  }

  return (
    <div className="w-full max-w-md rounded-[2px] border border-hairline bg-studio p-6 text-left sm:p-8">
      <p className="font-serif text-xs font-normal tracking-[0.2em] uppercase text-ink-muted">
        SLIDESOL
      </p>
      <h2 className="mt-3 font-serif text-2xl font-light text-espresso sm:text-3xl">
        You are signed in
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
        Your My SLIDESOL session is active. View your orders, saved delivery
        addresses, and wishlist, or continue exploring the collection.
      </p>
      <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:flex-wrap">
        <Link
          href="/account"
          className="inline-flex h-11 w-full items-center justify-center rounded-[2px] bg-espresso px-5 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
        >
          Go to My SLIDESOL
        </Link>
        <Link
          href="/collections/all"
          className="inline-flex h-11 w-full items-center justify-center rounded-[2px] border border-espresso bg-alabaster px-5 text-xs font-medium text-espresso transition-colors duration-150 hover:bg-beige focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
        >
          Browse slippers
        </Link>
        <ClerkSignOutButton
          onBeforeSignOut={clearLocalCookie}
          redirectUrl="/sign-in"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[2px] border border-hairline bg-studio px-5 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-espresso hover:text-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed sm:w-auto"
        />
      </div>
    </div>
  );
}

function ClerkSetupNotice({ mode }: { mode: "sign-in" | "sign-up" }) {
  const title =
    mode === "sign-in"
      ? "Sign in on My SLIDESOL"
      : "Create your account on My SLIDESOL";

  return (
    <div className="w-full max-w-md rounded-[2px] border border-hairline bg-studio p-6 text-left sm:p-8">
      <p className="text-xs font-medium text-ink-muted">Client account</p>
      <h2 className="mt-2 font-serif text-2xl font-light text-espresso">
        {title}
      </h2>
      {IS_DEV ? (
        <>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Clerk keys are not configured locally. Add them to{" "}
            <code className="rounded-[2px] border border-hairline bg-alabaster px-1.5 py-0.5 text-xs text-espresso">
              .env.local
            </code>{" "}
            and restart the server, or continue with standard account sign-in on
            My SLIDESOL.
          </p>
          <div className="mt-4 rounded-[2px] border border-hairline bg-alabaster p-3 font-mono text-xs leading-relaxed text-espresso break-all">
            <p>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...</p>
            <p>CLERK_SECRET_KEY=sk_test_...</p>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
          Continue to My SLIDESOL to sign in with your email address and
          password, manage your orders, and save delivery addresses.
        </p>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link
          href="/account"
          className="inline-flex h-11 w-full items-center justify-center rounded-[2px] bg-espresso px-5 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
        >
          Continue to My SLIDESOL
        </Link>
        <Link
          href="/collections/all"
          className="inline-flex h-11 w-full items-center justify-center rounded-[2px] border border-hairline px-5 text-xs font-medium text-espresso transition-colors duration-150 hover:border-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:w-auto"
        >
          Browse slippers
        </Link>
      </div>
    </div>
  );
}

export function ClerkSignInBox({
  routing = "hash",
  path,
  fallbackRedirectUrl = "/account",
}: ClerkAuthBoxProps = {}) {
  if (!isClerkConfiguredClient()) {
    return <ClerkSetupNotice mode="sign-in" />;
  }

  return (
    <>
      <Show when="signed-in">
        <ClerkSignedInCard />
      </Show>
      <Show when="signed-out">
        {routing === "path" && path ? (
          <SignIn
            routing="path"
            path={path}
            signUpUrl="/sign-up"
            fallbackRedirectUrl={fallbackRedirectUrl}
            appearance={SLIDESOL_CLERK_APPEARANCE}
          />
        ) : (
          <SignIn
            routing="hash"
            signUpUrl="/sign-up"
            fallbackRedirectUrl={fallbackRedirectUrl}
            appearance={SLIDESOL_CLERK_APPEARANCE}
          />
        )}
      </Show>
    </>
  );
}

export function ClerkSignUpBox({
  routing = "hash",
  path,
  fallbackRedirectUrl = "/account",
}: ClerkAuthBoxProps = {}) {
  if (!isClerkConfiguredClient()) {
    return <ClerkSetupNotice mode="sign-up" />;
  }

  return (
    <>
      <Show when="signed-in">
        <ClerkSignedInCard />
      </Show>
      <Show when="signed-out">
        {routing === "path" && path ? (
          <SignUp
            routing="path"
            path={path}
            signInUrl="/sign-in"
            fallbackRedirectUrl={fallbackRedirectUrl}
            appearance={SLIDESOL_CLERK_APPEARANCE}
          />
        ) : (
          <SignUp
            routing="hash"
            signInUrl="/sign-in"
            fallbackRedirectUrl={fallbackRedirectUrl}
            appearance={SLIDESOL_CLERK_APPEARANCE}
          />
        )}
      </Show>
    </>
  );
}
