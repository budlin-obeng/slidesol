import { NextRequest, NextResponse } from "next/server";

interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __slidesolRateLimitStore?: Map<string, RateLimitEntry>;
  __slidesolRateLimitLastPrune?: number;
};

const store =
  globalForRateLimit.__slidesolRateLimitStore ??
  new Map<string, RateLimitEntry>();
globalForRateLimit.__slidesolRateLimitStore = store;

const PRUNE_INTERVAL_MS = 60_000;
const MAX_KEYS = 10_000;

function pruneExpired(now: number, maxWindowMs: number) {
  const lastPrune = globalForRateLimit.__slidesolRateLimitLastPrune ?? 0;
  if (now - lastPrune < PRUNE_INTERVAL_MS && store.size < MAX_KEYS) {
    return;
  }
  globalForRateLimit.__slidesolRateLimitLastPrune = now;

  for (const [key, entry] of store.entries()) {
    const active = entry.timestamps.filter((t) => now - t < maxWindowMs);
    if (active.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = active;
    }
  }

  // Hard cap protection against memory exhaustion from high-cardinality keys
  if (store.size > MAX_KEYS) {
    const excess = store.size - MAX_KEYS;
    let removed = 0;
    for (const key of store.keys()) {
      store.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!/^[a-fA-F0-9:.[\]]+$/.test(trimmed)) return null;
  return trimmed;
}

export function getClientIp(request: NextRequest): string {
  // Trust platform-verified edge headers only when running on that platform
  // or when explicitly enabled via environment configuration.
  if (process.env.VERCEL === "1") {
    const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const first = normalizeIp(vercelForwarded.split(",")[0]);
      if (first) return first;
    }
  }

  if (Boolean(process.env.FLY_APP_NAME)) {
    const flyIp = normalizeIp(request.headers.get("fly-client-ip"));
    if (flyIp) return flyIp;
  }

  if (process.env.TRUST_CLOUDFLARE === "true") {
    const cfIp = normalizeIp(request.headers.get("cf-connecting-ip"));
    if (cfIp) return cfIp;
  }

  // Only trust reverse-proxy forwarding headers when explicitly configured.
  // Use the rightmost valid X-Forwarded-For entry appended by the trusted proxy
  // to resist client-injected leftmost IP spoofing.
  if (process.env.TRUST_PROXY === "true") {
    const forwardedFor = request.headers.get("x-forwarded-for");
    if (forwardedFor) {
      const parts = forwardedFor
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      for (let i = parts.length - 1; i >= 0; i--) {
        const candidate = normalizeIp(parts[i]);
        if (candidate) return candidate;
      }
    }

    const realIp = normalizeIp(request.headers.get("x-real-ip"));
    if (realIp) return realIp;
  }

  const runtimeIp = normalizeIp(
    (request as NextRequest & { ip?: string }).ip
  );
  if (runtimeIp) return runtimeIp;

  return "unknown";
}

/**
 * Inspect whether a key is already rate-limited without consuming an attempt.
 */
export function peekRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now, Math.max(options.windowMs, 15 * 60_000));

  const windowStart = now - options.windowMs;
  const entry = store.get(key);
  const active = entry
    ? entry.timestamps.filter((t) => t > windowStart)
    : [];

  if (entry) {
    if (active.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = active;
    }
  }

  if (active.length >= options.limit) {
    const oldest = active[0] ?? now;
    const retryAfterMs = Math.max(1_000, oldest + options.windowMs - now);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, options.limit - active.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Sliding-window rate limiter keyed by route + client identifier.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now, Math.max(options.windowMs, 15 * 60_000));

  const windowStart = now - options.windowMs;
  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  if (entry.timestamps.length >= options.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterMs = Math.max(1_000, oldest + options.windowMs - now);
    store.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
    };
  }

  entry.timestamps.push(now);
  store.set(key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, options.limit - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export const recordRateLimitHit = checkRateLimit;

export function rateLimitResponse(
  retryAfterSeconds: number,
  message = "Too many requests. Please wait a moment and try again."
) {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
      },
    }
  );
}
