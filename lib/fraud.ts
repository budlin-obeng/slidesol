export type FraudLevel = "low" | "medium" | "review";

export interface FraudScoreInput {
  totalGHS: number;
  totalPairs: number;
  isFirstTimeCustomer: boolean;
  isInternationalDhl: boolean;
  recentFailedOrders: number;
}

export interface FraudScoreResult {
  score: number;
  level: FraudLevel;
  reasons: string[];
}

export function scoreOrderFraud(input: FraudScoreInput): FraudScoreResult {
  let score = 0;
  const reasons: string[] = [];

  if (input.totalGHS >= 5000) {
    score += 45;
    reasons.push("High-value order (GHS 5,000+)");
  }

  if (input.totalPairs >= 6 && input.isFirstTimeCustomer) {
    score += 35;
    reasons.push("High pair count on first order");
  }

  if (input.isInternationalDhl && input.totalGHS >= 2500) {
    score += 25;
    reasons.push("High-value international DHL shipment");
  }

  if (input.recentFailedOrders >= 2) {
    score += 40;
    reasons.push("Multiple failed payment attempts in 24h");
  }

  const level: FraudLevel =
    score >= 60 ? "review" : score >= 30 ? "medium" : "low";

  return { score, level, reasons };
}
