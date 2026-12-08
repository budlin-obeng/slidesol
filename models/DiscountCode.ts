import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IDiscountCode extends Document {
  code: string;
  discountPercent: number;
  isBirthdayCode: boolean;
  birthdayYear?: number;
  userId?: Types.ObjectId;
  expiresAt: Date;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DiscountCodeSchema = new Schema<IDiscountCode>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    discountPercent: { type: Number, required: true, min: 1, max: 90 },
    isBirthdayCode: { type: Boolean, default: false },
    birthdayYear: { type: Number },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    expiresAt: { type: Date, required: true },
    usageLimit: { type: Number, required: true, min: 1, default: 100 },
    usedCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

DiscountCodeSchema.index(
  { userId: 1, birthdayYear: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isBirthdayCode: true,
      userId: { $exists: true },
      birthdayYear: { $exists: true },
    },
  }
);

const DiscountCode: Model<IDiscountCode> =
  mongoose.models.DiscountCode ||
  mongoose.model<IDiscountCode>("DiscountCode", DiscountCodeSchema);

export default DiscountCode;
