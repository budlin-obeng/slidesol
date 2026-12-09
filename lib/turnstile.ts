export interface TurnstileVerifyResult {
  ok: boolean;
  error?: string;
}

function getTurnstileSecret(): string {
  const raw = (process.env.TURNSTILE_SECRET_KEY || "").trim();
  if (!raw || /replace[_-]with/i.test(raw)) {
    return "";
  }
  return raw;
}

export function isTurnstileConfigured(): boolean {
  return Boolean(getTurnstileSecret());
}

/**
 * Verifies a Cloudflare Turnstile response token when TURNSTILE_SECRET_KEY is configured.
 * Falls back gracefully to `{ ok: true }` in local dev/demo when unset.
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp?: string
): Promise<TurnstileVerifyResult> {
  const secret = getTurnstileSecret();
  if (!secret) {
    return { ok: true };
  }

  const trimmedToken = (token || "").trim();
  if (!trimmedToken) {
    return {
      ok: false,
      error: "Please complete the human verification check and try again.",
    };
  }

  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", trimmedToken);
    if (remoteIp && !remoteIp.startsWith("fp:") && remoteIp !== "unknown") {
      form.set("remoteip", remoteIp);
    }

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(5_000),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        error: "Unable to verify human check. Please try again shortly.",
      };
    }

    const data = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };

    if (data?.success === true) {
      return { ok: true };
    }

    return {
      ok: false,
      error: "Human verification failed. Please refresh and try again.",
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach verification service. Please try again.",
    };
  }
}
