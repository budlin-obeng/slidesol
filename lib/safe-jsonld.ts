/**
 * Safely serializes data for embedding inside a `<script type="application/ld+json">` tag.
 * Escapes HTML/script-breaking characters (`<`, `>`, `&`) and JS line separators (`\u2028`, `\u2029`).
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
