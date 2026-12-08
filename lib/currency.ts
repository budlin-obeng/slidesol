export type CurrencyCode = "GHS" | "USD" | "GBP" | "EUR";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  rateFromGHS: number;
}

// Configurable informational preview rates (Base currency is always GHS for Paystack)
export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  GHS: { code: "GHS", symbol: "GHS ", label: "GHS", rateFromGHS: 1 },
  USD: { code: "USD", symbol: "$", label: "USD", rateFromGHS: 0.065 },
  GBP: { code: "GBP", symbol: "£", label: "GBP", rateFromGHS: 0.051 },
  EUR: { code: "EUR", symbol: "€", label: "EUR", rateFromGHS: 0.06 },
};

export const CURRENCY_LIST: CurrencyCode[] = ["GHS", "USD", "GBP", "EUR"];

export function convertFromGHS(amountGHS: number, currency: CurrencyCode): number {
  const safeAmount = typeof amountGHS === "number" && Number.isFinite(amountGHS) ? amountGHS : 0;
  const rate = CURRENCIES[currency]?.rateFromGHS ?? 1;
  return Math.round(safeAmount * rate);
}

export function formatMoney(amountGHS: number, currency: CurrencyCode = "GHS"): string {
  const safeAmount = typeof amountGHS === "number" && Number.isFinite(amountGHS) ? amountGHS : 0;
  const cfg = CURRENCIES[currency] || CURRENCIES.GHS;
  const converted = convertFromGHS(safeAmount, currency);
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(converted);
  return `${cfg.symbol}${formatted}`;
}

export function formatGHS(amountGHS: number): string {
  const safeAmount = typeof amountGHS === "number" && Number.isFinite(amountGHS) ? amountGHS : 0;
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(Math.round(safeAmount));
  return `GHS ${formatted}`;
}
