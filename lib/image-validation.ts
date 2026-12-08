export const ALLOWED_IMAGE_URL_ERROR =
  "Only Cloudinary image URLs (https://res.cloudinary.com/...) or built-in /images/... paths are allowed.";

const LOCAL_IMAGE_PATH_REGEX = /^\/images\/[a-zA-Z0-9/_-]+\.(?:jpe?g|png|webp)$/i;
const CLOUDINARY_UPLOAD_PATH_REGEX = /^\/[a-zA-Z0-9_-]+\/image\/upload\/.+$/;
const BLOCKED_EXTERNAL_EXTENSION_REGEX = /\.(?:svg|html?)$/i;

export function isAllowedProductImageUrl(
  value: string,
  options?: { allowEmpty?: boolean }
): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();

  if (trimmed === "") {
    return Boolean(options?.allowEmpty);
  }

  if (/[\r\n\t]/.test(trimmed)) {
    return false;
  }

  // Local bundled paths under /images/...
  if (trimmed.startsWith("/")) {
    if (trimmed.includes("..") || trimmed.includes("//")) {
      return false;
    }
    return LOCAL_IMAGE_PATH_REGEX.test(trimmed);
  }

  // External URLs: strictly HTTPS Cloudinary image upload URLs
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.hostname !== "res.cloudinary.com") return false;
  if (parsed.username !== "" || parsed.password !== "" || parsed.port !== "") {
    return false;
  }

  const pathname = parsed.pathname;
  const pathnameLower = pathname.toLowerCase();

  if (pathnameLower.includes("..") || pathnameLower.includes("%2e")) {
    return false;
  }

  if (!CLOUDINARY_UPLOAD_PATH_REGEX.test(pathname)) {
    return false;
  }

  if (BLOCKED_EXTERNAL_EXTENSION_REGEX.test(pathname)) {
    return false;
  }

  return true;
}
