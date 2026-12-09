export const ALLOWED_IMAGE_URL_ERROR =
  "Only Cloudinary image URLs (https://res.cloudinary.com/...) or built-in /images/... paths are allowed.";

const LOCAL_IMAGE_PATH_REGEX = /^\/images\/[a-zA-Z0-9/_-]+\.(?:jpe?g|png|webp)$/i;
const CLOUDINARY_UPLOAD_PATH_REGEX = /^\/([a-zA-Z0-9_-]+)\/image\/upload\/(.+)$/;
const BLOCKED_EXTERNAL_EXTENSION_REGEX = /\.(?:svg|svgz|html?)$/i;
const BLOCKED_CLOUDINARY_TRANSFORM_REGEX = /(?:^|[\/,])(?:f_svg|fl_attachment)(?:[\/,]|$)/i;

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

  if (
    pathnameLower.includes("..") ||
    pathnameLower.includes("%2e") ||
    pathnameLower.includes("/image/fetch/") ||
    pathnameLower.includes("/raw/upload/")
  ) {
    return false;
  }

  const uploadMatch = CLOUDINARY_UPLOAD_PATH_REGEX.exec(pathname);
  if (!uploadMatch) {
    return false;
  }

  const configuredCloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  if (
    configuredCloudName &&
    !/replace[-_]with/i.test(configuredCloudName) &&
    uploadMatch[1] !== configuredCloudName
  ) {
    return false;
  }

  const restPath = uploadMatch[2];
  if (
    BLOCKED_EXTERNAL_EXTENSION_REGEX.test(restPath) ||
    BLOCKED_CLOUDINARY_TRANSFORM_REGEX.test(restPath)
  ) {
    return false;
  }

  return true;
}
