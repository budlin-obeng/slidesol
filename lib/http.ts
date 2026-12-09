export interface SafeFetchResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error.trim();
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
  }
  if (status === 401) return "Authentication required.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "Requested resource was not found.";
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status >= 500) return "Service temporarily unavailable. Please try again shortly.";
  return "Request could not be completed. Please try again.";
}

export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeFetchResult<T>> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.name === "TimeoutError");
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort
        ? "Request timed out. Please check your connection and try again."
        : "Network error. Please check your connection and try again.",
    };
  }

  let rawText = "";
  try {
    rawText = await response.text();
  } catch {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: extractErrorMessage(null, response.status),
    };
  }

  let parsed: T | null = null;
  const trimmed = rawText.trim();
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed) as T;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      data: parsed,
      error: extractErrorMessage(parsed, response.status),
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed,
    error: null,
  };
}
