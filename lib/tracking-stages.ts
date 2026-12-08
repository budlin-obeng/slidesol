export const TRACKING_STAGES = [
  "Order Confirmed",
  "Payment Confirmed",
  "Processing",
  "Packed",
  "Shipped",
  "In Transit",
  "Customs Processing",
  "Out for Delivery",
  "Delivered",
  "Delivery Exception",
] as const;

export type TrackingStage = (typeof TRACKING_STAGES)[number];
