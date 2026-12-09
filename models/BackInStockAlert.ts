import mongoose, { Schema, Document, Model } from "mongoose";

export interface IBackInStockAlert extends Document {
  productCode: string;
  productName: string;
  color: string;
  size: string;
  email: string;
  notified: boolean;
  createdAt: Date;
}

const BackInStockAlertSchema = new Schema<IBackInStockAlert>(
  {
    productCode: { type: String, required: true, uppercase: true, trim: true, index: true },
    productName: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    notified: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

BackInStockAlertSchema.index(
  { productCode: 1, color: 1, size: 1, email: 1 },
  { unique: true }
);
BackInStockAlertSchema.index({ productCode: 1, color: 1, size: 1, notified: 1 });

const BackInStockAlert: Model<IBackInStockAlert> =
  mongoose.models.BackInStockAlert ||
  mongoose.model<IBackInStockAlert>("BackInStockAlert", BackInStockAlertSchema);

export default BackInStockAlert;
