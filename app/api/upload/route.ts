import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { requireAdminSession } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/audit";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_MULTIPART_BYTES = 6 * 1024 * 1024; // 6 MB (5 MB image + multipart overhead)
const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

class PayloadTooLargeError extends Error {
  constructor() {
    super("Image upload exceeds the 5 MB size limit.");
    this.name = "PayloadTooLargeError";
  }
}

async function readBoundedBody(
  request: NextRequest,
  maxBytes: number
): Promise<Uint8Array<ArrayBuffer>> {
  if (!request.body) {
    return new Uint8Array(new ArrayBuffer(0));
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel("Payload too large").catch(() => undefined);
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(new ArrayBuffer(totalBytes));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function isPlaceholderEnvValue(val?: string): boolean {
  if (!val || !val.trim()) return true;
  return /replace[_-]with/i.test(val.trim());
}

function detectImageMimeFromMagicBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export async function POST(request: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  const clientIp = getClientIp(request);
  const rateLimit = await checkRateLimitAsync(`upload:${clientIp}`, {
    limit: 30,
    windowMs: 15 * 60 * 1000,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse(
      rateLimit.retryAfterSeconds,
      "Too many image uploads. Please wait a few minutes and try again."
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (
    isPlaceholderEnvValue(cloudName) ||
    isPlaceholderEnvValue(apiKey) ||
    isPlaceholderEnvValue(apiSecret)
  ) {
    return NextResponse.json(
      {
        error:
          "Image upload storage is not configured. Please paste a Cloudinary image URL instead.",
      },
      { status: 503 }
    );
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Content-Type must be multipart/form-data." },
      { status: 400 }
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
      return NextResponse.json(
        { error: "Image upload exceeds the 5 MB size limit." },
        { status: 413 }
      );
    }
  }

  cloudinary.config({
    cloud_name: cloudName!.trim(),
    api_key: apiKey!.trim(),
    api_secret: apiSecret!.trim(),
  });

  try {
    let bufferedBytes: Uint8Array<ArrayBuffer>;
    try {
      bufferedBytes = await readBoundedBody(request, MAX_MULTIPART_BYTES);
    } catch (readError) {
      if (readError instanceof PayloadTooLargeError) {
        return NextResponse.json(
          { error: "Image upload exceeds the 5 MB size limit." },
          { status: 413 }
        );
      }
      throw readError;
    }

    let formData: FormData;
    try {
      const boundedRequest = new Request(request.url, {
        method: "POST",
        headers: { "content-type": contentType },
        body: bufferedBytes,
      });
      formData = await boundedRequest.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart upload payload." },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No image file provided." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Image must be between 1 byte and 5 MB." },
        { status: 413 }
      );
    }

    const declaredMime = file.type.trim().toLowerCase();
    if (!ALLOWED_MIMES.has(declaredMime)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, and WebP images are permitted." },
        { status: 400 }
      );
    }

    const normalizedDeclaredMime =
      declaredMime === "image/jpg" ? "image/jpeg" : declaredMime;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (buffer.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds the 5 MB upload limit." },
        { status: 413 }
      );
    }

    const detectedMime = detectImageMimeFromMagicBytes(buffer);
    if (!detectedMime || detectedMime !== normalizedDeclaredMime) {
      return NextResponse.json(
        {
          error:
            "File contents do not match an allowed image format (JPEG, PNG, or WebP).",
        },
        { status: 400 }
      );
    }

    const dataUri = `data:${detectedMime};base64,${buffer.toString("base64")}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: "slidesol/products",
      resource_type: "image",
      allowed_formats: ["jpg", "jpeg", "png", "webp"],
      timeout: 25000,
      transformation: [
        {
          width: 900,
          height: 1200,
          crop: "fill",
          gravity: "auto",
          background: "white",
          quality: "auto",
        },
      ],
    });

    const optimizedUrl = cloudinary.url(result.public_id, {
      secure: true,
      resource_type: "image",
      type: "upload",
      version: result.version,
      format: result.format,
      transformation: [{ quality: "auto", fetch_format: "auto" }],
    });

    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "media.upload",
      resourceType: "CloudinaryAsset",
      resourceId: result.public_id,
      summary: `Uploaded ${detectedMime} (${Math.round(buffer.length / 1024)} KB)`,
      ip: clientIp,
    });

    return NextResponse.json({
      url: optimizedUrl || result.secure_url,
      publicId: result.public_id,
    });
  } catch (error) {
    console.error("Image upload error:", error);
    return NextResponse.json(
      { error: "Image upload failed. Please try again." },
      { status: 500 }
    );
  }
}
