import mongoose, { Schema, Document, Model, Types } from "mongoose";
import { TRACKING_STAGES, type TrackingStage } from "@/lib/tracking-stages";

export { TRACKING_STAGES, type TrackingStage };

export interface ITrackingEntry {
  stage: TrackingStage;
  note: string;
  timestamp: Date;
  completed: boolean;
}

export interface IOrderItem {
  productId: Types.ObjectId;
  productCode: string;
  name: string;
  slug: string;
  image: string;
  color: string;
  size: string;
  quantity: number;
  unitPriceGHS: number;
}

export interface INotificationLog {
  channel: "email" | "sms";
  recipient: string;
  stage: string;
  message: string;
  status: "logged" | "sent" | "failed";
  provider: string;
  sentAt: Date;
}

export interface IFraudCheck {
  score: number;
  level: "low" | "medium" | "review";
  reasons: string[];
  clearedBy?: string;
  clearedAt?: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  userId?: Types.ObjectId;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    whatsapp: string;
  };
  shippingAddress: {
    country: string;
    region?: string;
    city: string;
    landmarkOrGps?: string;
    streetAddress?: string;
    postalCode?: string;
  };
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  courier: "Speedaf" | "DHL";
  trackingNumber: string;
  estimatedDelivery: string;
  trackingTimeline: ITrackingEntry[];
  items: IOrderItem[];
  pricing: {
    subtotalGHS: number;
    discountGHS: number;
    discountCode?: string;
    shippingFeeGHS: number;
    totalGHS: number;
    displayCurrency: "GHS" | "USD" | "GBP" | "EUR";
    exchangeRateUsed: number;
  };
  payment: {
    status: "Pending" | "Paid" | "Failed" | "Reversed" | "Disputed";
    paystackReference: string;
    channel: string;
    paidAt?: Date;
  };
  giftNote?: string;
  idempotencyKey?: string;
  inventoryDecremented: boolean;
  oversoldRefundRequired?: boolean;
  fraudCheck?: IFraudCheck;
  notifications: INotificationLog[];
  createdAt: Date;
  updatedAt: Date;
}

const TrackingEntrySchema = new Schema<ITrackingEntry>(
  {
    stage: { type: String, required: true, enum: TRACKING_STAGES },
    note: { type: String, default: "" },
    timestamp: { type: Date, default: Date.now },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productCode: { type: String, required: true, uppercase: true },
    name: { type: String, required: true },
    slug: { type: String, default: "" },
    image: { type: String, required: true },
    color: { type: String, required: true },
    size: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceGHS: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    channel: { type: String, enum: ["email", "sms"], required: true },
    recipient: { type: String, required: true },
    stage: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ["logged", "sent", "failed"], default: "logged" },
    provider: { type: String, default: "console" },
    sentAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const FraudCheckSchema = new Schema<IFraudCheck>(
  {
    score: { type: Number, required: true, min: 0 },
    level: { type: String, required: true, enum: ["low", "medium", "review"] },
    reasons: { type: [String], default: [] },
    clearedBy: { type: String, trim: true },
    clearedAt: { type: Date },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    customer: {
      fullName: { type: String, required: true, trim: true },
      email: { type: String, required: true, lowercase: true, trim: true, index: true },
      phone: { type: String, required: true, trim: true },
      whatsapp: { type: String, default: "", trim: true },
    },
    shippingAddress: {
      country: { type: String, required: true, trim: true },
      region: { type: String, default: "", trim: true },
      city: { type: String, required: true, trim: true },
      landmarkOrGps: { type: String, default: "", trim: true },
      streetAddress: { type: String, default: "", trim: true },
      postalCode: { type: String, default: "", trim: true },
    },
    deliveryMethod: {
      type: String,
      enum: ["delivery", "pickup"],
      default: "delivery",
    },
    pickupStore: { type: String, default: "", trim: true },
    courier: { type: String, required: true, enum: ["Speedaf", "DHL"] },
    trackingNumber: { type: String, default: "", trim: true, index: true },
    estimatedDelivery: { type: String, required: true },
    trackingTimeline: { type: [TrackingEntrySchema], required: true, default: [] },
    items: { type: [OrderItemSchema], required: true },
    pricing: {
      subtotalGHS: { type: Number, required: true, min: 0 },
      discountGHS: { type: Number, default: 0, min: 0 },
      discountCode: { type: String, default: "" },
      shippingFeeGHS: { type: Number, required: true, min: 0 },
      totalGHS: { type: Number, required: true, min: 0 },
      displayCurrency: {
        type: String,
        enum: ["GHS", "USD", "GBP", "EUR"],
        default: "GHS",
      },
      exchangeRateUsed: { type: Number, default: 1 },
    },
    payment: {
      status: {
        type: String,
        enum: ["Pending", "Paid", "Failed", "Reversed", "Disputed"],
        default: "Pending",
        index: true,
      },
      paystackReference: { type: String, required: true, unique: true, index: true },
      channel: { type: String, default: "" },
      paidAt: { type: Date },
    },
    giftNote: { type: String, default: "", trim: true, maxlength: 180 },
    idempotencyKey: { type: String, trim: true },
    inventoryDecremented: { type: Boolean, default: false },
    oversoldRefundRequired: { type: Boolean, default: false },
    fraudCheck: { type: FraudCheckSchema, required: false },
    notifications: { type: [NotificationLogSchema], default: [] },
  },
  { timestamps: true }
);

OrderSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ "customer.email": 1, createdAt: -1 });
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ trackingNumber: 1, courier: 1 });
OrderSchema.index({ "payment.status": 1, "payment.paidAt": -1 });

const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);

export default Order;
