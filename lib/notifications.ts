import type { INotificationLog, TrackingStage } from "@/models/Order";

interface NotificationPayload {
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  country?: string;
  stage: TrackingStage;
  courier: "Speedaf" | "DHL";
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  trackingNumber?: string;
  note?: string;
}

export function isPlaceholderValue(value: string): boolean {
  return /replace[-_]with/i.test(value);
}

function hasConfiguredSecret(value: string | undefined): boolean {
  const trimmed = (value || "").trim();
  return Boolean(trimmed) && !isPlaceholderValue(trimmed);
}

export function normalizeArkeselPhone(
  rawPhone: string,
  country?: string
): string | null {
  const trimmed = String(rawPhone || "").trim();
  if (!trimmed) return null;

  // Strip whitespace and common formatting characters (+, -, (, ), spaces, dots)
  const stripped = trimmed.replace(/[\s+\-().]/g, "");
  if (!/^\d+$/.test(stripped)) return null;

  let normalized = stripped;

  // Strip international 00 dialing prefix (e.g. 00233... -> 233..., 0044... -> 44...)
  if (normalized.startsWith("00")) {
    normalized = normalized.slice(2);
  }

  // Strip Ghana trunk zero after country code (2330 + 9 digits -> 233 + 9 digits)
  if (/^2330\d{9}$/.test(normalized)) {
    normalized = `233${normalized.slice(4)}`;
  }

  const normalizedCountry = (country || "").trim().toLowerCase();
  const isGhanaOrOmitted = !normalizedCountry || normalizedCountry === "ghana";

  // 9-digit Ghana subscriber number without leading 0 or country code (e.g. 244556677 -> 233244556677)
  if (isGhanaOrOmitted && /^[2-9]\d{8}$/.test(normalized)) {
    normalized = `233${normalized}`;
  }

  // 10-digit Ghana domestic number starting with 0 (e.g. 0244556677 -> 233244556677)
  if (isGhanaOrOmitted && /^0\d{9}$/.test(normalized)) {
    normalized = `233${normalized.slice(1)}`;
  }

  // Reject any remaining leading-zero domestic number (e.g. non-Ghana domestic number without country code)
  if (normalized.startsWith("0")) {
    return null;
  }

  if (normalized.length < 10 || normalized.length > 15) {
    return null;
  }

  return normalized;
}

function maskEmailForLog(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

function maskPhoneForLog(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

export async function dispatchOrderStageNotifications(
  payload: NotificationPayload
): Promise<INotificationLog[]> {
  const logs: INotificationLog[] = [];
  const fulfillmentFragment =
    payload.deliveryMethod === "pickup"
      ? ` In-store pickup: ${payload.pickupStore?.trim() || "Osu Flagship, Accra"}.`
      : payload.trackingNumber
        ? ` Courier: ${payload.courier} (${payload.trackingNumber}).`
        : ` Courier: ${payload.courier}.`;
  const noteFragment = payload.note ? ` ${payload.note}` : "";

  const message = `SLIDESOL Order ${payload.orderNumber} updated to "${payload.stage}".${fulfillmentFragment}${noteFragment}`;

  // Email adapter (Resend when RESEND_API_KEY is configured, otherwise structured log)
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const hasResendKey = hasConfiguredSecret(resendApiKey);
  const emailProvider = hasResendKey ? "resend" : "console";
  let emailStatus: "logged" | "sent" | "failed" = "logged";

  if (hasResendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "SLIDESOL <concierge@slidesol.com>",
          to: [payload.email],
          subject: `SLIDESOL ${payload.orderNumber} — ${payload.stage}`,
          text: `Hello ${payload.customerName},\n\n${message}\n\nTrack your order anytime at ${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/track`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        emailStatus = "sent";
      } else {
        emailStatus = "failed";
        console.warn(
          `[SLIDESOL Email Warning] provider=resend order=${payload.orderNumber} status=${res.status}`
        );
      }
    } catch (err) {
      emailStatus = "failed";
      console.warn(
        `[SLIDESOL Email Warning] provider=resend order=${payload.orderNumber} error=${err instanceof Error ? err.message : "request_failed"}`
      );
    }
  } else {
    console.info(
      `[SLIDESOL Email Dispatch] to=${maskEmailForLog(payload.email)} order=${payload.orderNumber} stage=${payload.stage}`
    );
  }

  logs.push({
    channel: "email",
    recipient: payload.email,
    stage: payload.stage,
    message,
    status: emailStatus,
    provider: emailProvider,
    sentAt: new Date(),
  });

  // SMS adapter (Arkesel when SMS_PROVIDER=arkesel and SMS_API_KEY are configured)
  const configuredSmsProvider = (process.env.SMS_PROVIDER || "")
    .trim()
    .toLowerCase();
  const smsApiKey = (process.env.SMS_API_KEY || "").trim();
  const hasSmsKey = hasConfiguredSecret(smsApiKey);
  const isArkesel = hasSmsKey && configuredSmsProvider === "arkesel";
  const smsProvider = isArkesel
    ? "arkesel"
    : hasSmsKey
      ? configuredSmsProvider || "custom"
      : "console";
  let smsStatus: "logged" | "sent" | "failed" = "logged";
  let smsRecipient = payload.phone;

  if (isArkesel) {
    const normalizedPhone = normalizeArkeselPhone(
      payload.phone,
      payload.country
    );
    if (!normalizedPhone) {
      smsStatus = "failed";
      console.warn(
        `[SLIDESOL SMS Warning] provider=arkesel order=${payload.orderNumber} reason=invalid_phone phone=${maskPhoneForLog(payload.phone)}`
      );
    } else {
      smsRecipient = normalizedPhone;
      try {
        const res = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
          method: "POST",
          headers: {
            "api-key": smsApiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sender: process.env.SMS_SENDER_ID || "SLIDESOL",
            message,
            recipients: [normalizedPhone],
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const data = (await res.json().catch(() => null)) as {
          status?: string;
          message?: string;
        } | null;

        if (!res.ok || data?.status?.toLowerCase() === "error") {
          smsStatus = "failed";
          console.warn(
            `[SLIDESOL SMS Warning] provider=arkesel order=${payload.orderNumber} httpStatus=${res.status} apiStatus=${data?.status || "unknown"} message=${data?.message || "none"}`
          );
        } else {
          smsStatus = "sent";
        }
      } catch (err) {
        smsStatus = "failed";
        console.warn(
          `[SLIDESOL SMS Warning] provider=arkesel order=${payload.orderNumber} error=${err instanceof Error ? err.message : "request_failed"}`
        );
      }
    }
  } else {
    console.info(
      `[SLIDESOL SMS Dispatch] to=${maskPhoneForLog(payload.phone)} order=${payload.orderNumber} stage=${payload.stage}`
    );
  }

  logs.push({
    channel: "sms",
    recipient: smsRecipient,
    stage: payload.stage,
    message,
    status: smsStatus,
    provider: smsProvider,
    sentAt: new Date(),
  });

  return logs;
}
