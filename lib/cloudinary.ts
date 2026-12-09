const CLOUDINARY_UPLOAD_REGEX =
  /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i;

const TRANSFORMATION_TOKEN_REGEX =
  /(?:^|,)(?:f_|q_|w_|h_|c_|g_|ar_|e_|dpr_|fl_|t_|b_|r_|bo_|o_|co_|l_|u_)/;

function parseCloudinaryUploadUrl(
  url: string
): { prefix: string; rest: string; firstSegment: string; hasTransform: boolean } | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  const match = CLOUDINARY_UPLOAD_REGEX.exec(trimmed);
  if (!match) return null;

  const prefix = match[1];
  const rest = match[2];
  const slashIndex = rest.indexOf("/");
  const firstSegment = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
  const isVersionSegment = /^v\d+$/.test(firstSegment);
  const hasTransform =
    !isVersionSegment && TRANSFORMATION_TOKEN_REGEX.test(firstSegment);

  return { prefix, rest, firstSegment, hasTransform };
}

/**
 * Injects Cloudinary responsive optimization transforms into res.cloudinary.com
 * image upload URLs. Leaves already-transformed URLs and local/non-Cloudinary
 * URLs untouched.
 */
export function optimizeCloudinaryUrl(url: string, width = 900): string {
  const parsed = parseCloudinaryUploadUrl(url);
  if (!parsed) return url;
  if (parsed.hasTransform) return url;

  const safeWidth =
    Number.isFinite(width) && width > 0 ? Math.round(width) : 900;
  const transforms = `f_auto,q_auto:good,c_fill,g_auto,ar_3:4,w_${safeWidth}`;
  return `${parsed.prefix}${transforms}/${parsed.rest}`;
}

/**
 * Returns a tiny LQIP blur placeholder URL for Cloudinary images,
 * or undefined for local / non-Cloudinary URLs.
 */
export function getCloudinaryBlurUrl(url: string): string | undefined {
  const parsed = parseCloudinaryUploadUrl(url);
  if (!parsed) return undefined;

  const blurTransforms = "w_24,e_blur:800,q_auto:low,f_auto";
  if (parsed.hasTransform) {
    const slashIndex = parsed.rest.indexOf("/");
    const tail = slashIndex === -1 ? "" : parsed.rest.slice(slashIndex + 1);
    return tail
      ? `${parsed.prefix}${blurTransforms}/${tail}`
      : `${parsed.prefix}${blurTransforms}/${parsed.rest}`;
  }

  return `${parsed.prefix}${blurTransforms}/${parsed.rest}`;
}
