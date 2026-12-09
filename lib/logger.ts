type LogLevel = "info" | "warn" | "error" | "security_alert";

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|secret|token|authorization|cookie|api[_-]?key|signature|credential|private[_-]?key/i;
const EMAIL_KEY_PATTERN = /email/i;
const PHONE_KEY_PATTERN = /phone|whatsapp|mobile|tel/i;

const EMAIL_VALUE_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const TOKEN_VALUE_REGEX =
  /\b(?:Bearer\s+[A-Za-z0-9._-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|(?:sk|pk)_(?:live|test)_[A-Za-z0-9]+|whsec_[A-Za-z0-9+/=]+)\b/g;
const PHONE_VALUE_REGEX = /(?<!\w)(?:\+?\d[\s().-]*){9,15}(?!\w)/g;

const MAX_SANITIZE_DEPTH = 6;

function redactEmailString(value: string): string {
  const trimmed = value.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0) return "[REDACTED_EMAIL]";
  const domain = trimmed.slice(atIndex + 1);
  return `${trimmed[0]}***@${domain}`;
}

function redactPhoneString(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 4) return "[REDACTED_PHONE]";
  return `***${digits.slice(-4)}`;
}

function redactFreeText(value: string): string {
  return value
    .replace(TOKEN_VALUE_REGEX, "[REDACTED_TOKEN]")
    .replace(EMAIL_VALUE_REGEX, "[REDACTED_EMAIL]")
    .replace(PHONE_VALUE_REGEX, "[REDACTED_PHONE]");
}

function sanitizeValue(
  value: unknown,
  key?: string,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  if (value === null || value === undefined) return value;

  if (key && SENSITIVE_KEY_PATTERN.test(key)) {
    return "[REDACTED]";
  }

  if (typeof value === "string") {
    if (key && EMAIL_KEY_PATTERN.test(key)) {
      return redactEmailString(value);
    }
    if (key && PHONE_KEY_PATTERN.test(key)) {
      return redactPhoneString(value);
    }
    return redactFreeText(value);
  }

  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactFreeText(value.message),
    };
  }

  if (depth >= MAX_SANITIZE_DEPTH) {
    return "[TRUNCATED]";
  }

  if (Array.isArray(value)) {
    return value
      .slice(0, 50)
      .map((item) => sanitizeValue(item, undefined, depth + 1, seen));
  }

  if (typeof value === "object") {
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeValue(v, k, depth + 1, seen);
    }
    return out;
  }

  return String(value);
}

function emitLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): Record<string, unknown> {
  const sanitizedMeta = meta
    ? (sanitizeValue(meta) as Record<string, unknown>)
    : {};
  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    service: "slidesol",
    event,
    ...sanitizedMeta,
  };

  const serialized = JSON.stringify(entry);
  if (level === "info") {
    console.info(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.error(serialized);
  }

  return entry;
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  emitLog("info", event, meta);
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  emitLog("warn", event, meta);
}

export function logError(event: string, meta?: Record<string, unknown>): void {
  emitLog("error", event, meta);
}

export function logSecurityAlert(
  event: string,
  meta?: Record<string, unknown>
): void {
  const entry = emitLog("security_alert", event, meta);

  const webhookUrl = (process.env.OPS_ALERT_WEBHOOK_URL || "").trim();
  if (
    webhookUrl &&
    (webhookUrl.startsWith("https://") || webhookUrl.startsWith("http://")) &&
    !/replace[_-]with/i.test(webhookUrl)
  ) {
    void fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `[SLIDESOL SECURITY] ${event}`,
        ...entry,
      }),
      signal: AbortSignal.timeout(4_000),
    }).catch(() => {
      // Never throw or block request paths on alert webhook delivery failure
    });
  }
}
