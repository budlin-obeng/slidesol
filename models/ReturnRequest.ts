import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IReturnItem {
  productCode: string;
  name: string;
  color: string;
  size: string;
  quantity: number;
  requestedSize?: string;
}

export interface IReturnRequest extends Document {
  orderNumber: string;
  userId?: Types.ObjectId;
  customerEmail: string;
  type: "Return" | "Exchange";
  items: IReturnItem[];
  reason: string;
  status: "Requested" | "Approved" | "In Transit" | "Completed" | "Rejected";
  adminNote: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReturnItemSchema = new Schema<IReturnItem>(
  {
    productCode: { type: String, required: true, uppercase: true },
    name: { type: String, required: true },
    color: { type: String, required: true },
    size: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    requestedSize: { type: String, default: "" },
  },
  { _id: false }
);

const ReturnRequestSchema = new Schema<IReturnRequest>(
  {
    orderNumber: { type: String, required: true, uppercase: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: ["Return", "Exchange"], required: true },
    items: { type: [ReturnItemSchema], required: true },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["Requested", "Approved", "In Transit", "Completed", "Rejected"],
      default: "Requested",
      index: true,
    },
    adminNote: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

const ReturnRequest: Model<IReturnRequest> =
  mongoose.models.ReturnRequest ||
  mongoose.model<IReturnRequest>("ReturnRequest", ReturnRequestSchema);

export default ReturnRequest;
