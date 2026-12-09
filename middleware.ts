import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";

function isClerkConfigured(): boolean {
  const secretKey = (process.env.CLERK_SECRET_KEY || "").trim();
  const publishableKey = (
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || ""
  ).trim();
  return secretKey.startsWith("sk_") && publishableKey.startsWith("pk_");
}

function isProtectedAdminPath(pathname: string): boolean {
  return (
    (pathname === "/admin" || pathname.startsWith("/admin/")) &&
    pathname !== "/admin/login" &&
    !pathname.startsWith("/admin/login/")
  );
}

function isProtectedAccountPath(pathname: string): boolean {
  return pathname === "/account" || pathname.startsWith("/account/");
}

function nextWithPathname(request: NextRequest): NextResponse {
  const requestHeaders = new Headers(request.headers);
  const fullPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  requestHeaders.set("x-slidesol-pathname", fullPath);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

const clerkAuthMiddleware = clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl;
  const fullPath = `${pathname}${search}`;

  if (isProtectedAdminPath(pathname) || isProtectedAccountPath(pathname)) {
    const { userId } = await auth();
    if (!userId) {
      const signInUrl = new URL("/sign-in", request.url);
      signInUrl.searchParams.set("redirect_url", fullPath);
      return NextResponse.redirect(signInUrl);
    }
  }

  return nextWithPathname(request);
});

export function middleware(request: NextRequest, event: NextFetchEvent) {
  if (isClerkConfigured()) {
    return clerkAuthMiddleware(request, event);
  }

  const { pathname, search } = request.nextUrl;
  if (isProtectedAdminPath(pathname) || isProtectedAccountPath(pathname)) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("redirect_url", `${pathname}${search}`);
    return NextResponse.redirect(signInUrl);
  }

  return nextWithPathname(request);
}

export const config = {
  matcher: [
    "/((?!_next|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|api/health(?:/|$)|[^?]*\\.(?:html?|css|js|json|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|xml|txt|mp4|webm)).*)",
    "/(api(?!/health(?:/|$))|trpc)(.*)",
  ],
};
