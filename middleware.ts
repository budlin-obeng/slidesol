import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { clerkMiddleware } from "@clerk/nextjs/server";

const SESSION_COOKIE_NAME = "slidesol_session";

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

function base64UrlToUint8Array(str: string): Uint8Array {
  const padded =
    str.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyJwtRole(token: string): Promise<string | null> {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      return null;
    }

    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, signatureB64] = parts;

    const headerJson = new TextDecoder().decode(base64UrlToUint8Array(headerB64));
    const header = JSON.parse(headerJson);
    if (!header || header.alg !== "HS256") return null;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = base64UrlToUint8Array(signatureB64);
    const valid = await crypto.subtle.verify("HMAC", key, sig as BufferSource, data);
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(payloadJson);
    if (!payload || typeof payload.exp !== "number") return null;

    const nowSeconds = Date.now() / 1000;
    if (nowSeconds >= payload.exp) return null;
    if (typeof payload.nbf === "number" && nowSeconds < payload.nbf) return null;

    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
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

async function legacyAdminMiddleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const fullPath = `${pathname}${search}`;

  if (isProtectedAdminPath(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("next", fullPath);
      return NextResponse.redirect(loginUrl);
    }

    const role = await verifyJwtRole(token);
    if (role !== "admin") {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("error", "unauthorized");
      loginUrl.searchParams.set("next", fullPath);
      return NextResponse.redirect(loginUrl);
    }
  }

  return nextWithPathname(request);
}

const clerkAuthMiddleware = clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl;
  const fullPath = `${pathname}${search}`;

  if (isProtectedAdminPath(pathname)) {
    const { userId } = await auth();
    if (!userId) {
      // Allow verified legacy JWT admin sessions when migrating or using dev login
      const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      const legacyRole = token ? await verifyJwtRole(token) : null;
      if (legacyRole === "admin") {
        return nextWithPathname(request);
      }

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
  return legacyAdminMiddleware(request);
}

export const config = {
  matcher: [
    "/((?!_next|sitemap\\.xml|robots\\.txt|manifest\\.webmanifest|api/health(?:/|$)|[^?]*\\.(?:html?|css|js|json|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|xml|txt|mp4|webm)).*)",
    "/(api(?!/health(?:/|$))|trpc)(.*)",
  ],
};
