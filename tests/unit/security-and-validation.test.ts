import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALLOWED_IMAGE_URL_ERROR,
  isAllowedProductImageUrl,
} from "@/lib/image-validation";
import { safeFetchJson } from "@/lib/http";

describe("isAllowedProductImageUrl", () => {
  const originalCloudName = process.env.CLOUDINARY_CLOUD_NAME;

  afterEach(() => {
    if (originalCloudName === undefined) {
      delete process.env.CLOUDINARY_CLOUD_NAME;
    } else {
      process.env.CLOUDINARY_CLOUD_NAME = originalCloudName;
    }
  });

  it("exports a descriptive validation error message", () => {
    expect(ALLOWED_IMAGE_URL_ERROR).toContain("res.cloudinary.com");
    expect(ALLOWED_IMAGE_URL_ERROR).toContain("/images/");
  });

  it("accepts valid local /images/... raster paths", () => {
    expect(isAllowedProductImageUrl("/images/slides/obsidian-01.jpg")).toBe(true);
    expect(isAllowedProductImageUrl("/images/slides/obsidian-01.jpeg")).toBe(true);
    expect(isAllowedProductImageUrl("/images/hero/banner.png")).toBe(true);
    expect(isAllowedProductImageUrl("/images/lookbook/drop-02.webp")).toBe(true);
  });

  it("rejects invalid local paths, traversal, and SVG files", () => {
    expect(isAllowedProductImageUrl("/images/../secret.png")).toBe(false);
    expect(isAllowedProductImageUrl("/images//double-slash.png")).toBe(false);
    expect(isAllowedProductImageUrl("/images/logo.svg")).toBe(false);
    expect(isAllowedProductImageUrl("/other/slide.jpg")).toBe(false);
    expect(isAllowedProductImageUrl("/images/slide.jpg\nhttps://evil.com")).toBe(false);
  });

  it("respects the allowEmpty option", () => {
    expect(isAllowedProductImageUrl("")).toBe(false);
    expect(isAllowedProductImageUrl("   ")).toBe(false);
    expect(isAllowedProductImageUrl("", { allowEmpty: true })).toBe(true);
    expect(isAllowedProductImageUrl("   ", { allowEmpty: true })).toBe(true);
  });

  it("accepts valid Cloudinary HTTPS upload URLs matching CLOUDINARY_CLOUD_NAME", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "slidesol-prod";

    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/v1710000000/products/dune-slide.webp"
      )
    ).toBe(true);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/f_auto,q_auto/products/dune-slide.jpg"
      )
    ).toBe(true);
  });

  it("rejects non-Cloudinary external URLs and insecure HTTP", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "slidesol-prod";

    expect(isAllowedProductImageUrl("https://evil.com/x.jpg")).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "http://res.cloudinary.com/slidesol-prod/image/upload/v1/products/dune.jpg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com:8443/slidesol-prod/image/upload/v1/products/dune.jpg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://user:pass@res.cloudinary.com/slidesol-prod/image/upload/v1/products/dune.jpg"
      )
    ).toBe(false);
  });

  it("rejects wrong Cloudinary cloud name when CLOUDINARY_CLOUD_NAME is configured", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "slidesol-prod";

    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/attacker-cloud/image/upload/v1/products/dune.jpg"
      )
    ).toBe(false);
  });

  it("rejects SVG, attachment transforms, raw uploads, and remote-fetch Cloudinary URLs", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "slidesol-prod";

    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/v1/products/payload.svg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/v1/products/payload.svgz"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/f_svg/v1/products/dune.jpg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/upload/fl_attachment/v1/products/dune.jpg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/image/fetch/https://evil.com/x.jpg"
      )
    ).toBe(false);
    expect(
      isAllowedProductImageUrl(
        "https://res.cloudinary.com/slidesol-prod/raw/upload/v1/products/file.html"
      )
    ).toBe(false);
  });
});

describe("safeFetchJson", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns parsed JSON payload for a valid 200 response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, id: "ord_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await safeFetchJson<{ ok: boolean; id: string }>("/api/orders");

    expect(result).toEqual({
      ok: true,
      status: 200,
      data: { ok: true, id: "ord_123" },
      error: null,
    });
  });

  it("returns structured error message for a JSON 400 response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Selected size is out of stock." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await safeFetchJson<{ error: string }>("/api/checkout", {
      method: "POST",
    });

    expect(result).toEqual({
      ok: false,
      status: 400,
      data: { error: "Selected size is out of stock." },
      error: "Selected size is out of stock.",
    });
  });

  it("handles non-JSON HTML 502 Bad Gateway without throwing and returns a clean error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("<html><body><h1>502 Bad Gateway</h1></body></html>", {
        status: 502,
        headers: { "Content-Type": "text/html" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await safeFetchJson("/api/products");

    expect(result).toEqual({
      ok: false,
      status: 502,
      data: null,
      error: "Service temporarily unavailable. Please try again shortly.",
    });
  });

  it("handles network fetch rejection cleanly without throwing", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await safeFetchJson("/api/orders");

    expect(result).toEqual({
      ok: false,
      status: 0,
      data: null,
      error: "Network error. Please check your connection and try again.",
    });
  });

  it("handles request timeout / AbortError cleanly", async () => {
    const abortError = new Error("The operation was aborted.");
    abortError.name = "AbortError";
    const fetchMock = vi.fn().mockRejectedValue(abortError);
    vi.stubGlobal("fetch", fetchMock);

    const result = await safeFetchJson("/api/orders");

    expect(result).toEqual({
      ok: false,
      status: 0,
      data: null,
      error: "Request timed out. Please check your connection and try again.",
    });
  });
});
