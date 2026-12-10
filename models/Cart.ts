import mongoose, { Schema, Document, Model } from "mongoose";

export const CART_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface ICartItem {
  productId: string;
  productCode: string;
  slug: string;
  name: string;
  image: string;
  color: string;
  size: string;
  priceGHS: number;
  quantity: number;
}

export interface ICart extends Document {
  userId?: string;
  email?: string;
  items: ICartItem[];
  recoveryEmailSentAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: String, required: true, trim: true },
    productCode: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    priceGHS: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const CartSchema = new Schema<ICart>(
  {
    userId: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true, index: true },
    items: { type: [CartItemSchema], default: [] },
    recoveryEmailSentAt: { type: Date, default: null },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + CART_TTL_MS),
    },
  },
  { timestamps: true }
);

CartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
CartSchema.index({ userId: 1 }, { unique: true, sparse: true });
CartSchema.index({ recoveryEmailSentAt: 1, updatedAt: 1 });

const Cart: Model<ICart> =
  mongoose.models.Cart || mongoose.model<ICart>("Cart", CartSchema);

export default Cart;
