import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ISavedAddress {
  _id?: Types.ObjectId;
  label: string;
  country: string;
  region?: string;
  city: string;
  landmarkOrGps?: string;
  streetAddress?: string;
  postalCode?: string;
  isDefault: boolean;
}

export interface IUser extends Document {
  clerkId?: string;
  fullName: string;
  email: string;
  passwordHash: string;
  phone: string;
  birthday?: {
    month: number;
    day: number;
  };
  birthdayLocked: boolean;
  wishlist: Types.ObjectId[];
  savedAddresses: ISavedAddress[];
  role: "customer" | "admin";
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const SavedAddressSchema = new Schema<ISavedAddress>({
  label: { type: String, required: true, trim: true },
  country: { type: String, required: true, trim: true },
  region: { type: String, default: "", trim: true },
  city: { type: String, required: true, trim: true },
  landmarkOrGps: { type: String, default: "", trim: true },
  streetAddress: { type: String, default: "", trim: true },
  postalCode: { type: String, default: "", trim: true },
  isDefault: { type: Boolean, default: false },
});

const UserSchema = new Schema<IUser>(
  {
    clerkId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    fullName: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: false, default: "" },
    phone: { type: String, default: "", trim: true },
    birthday: {
      month: { type: Number, min: 1, max: 12 },
      day: { type: Number, min: 1, max: 31 },
    },
    birthdayLocked: { type: Boolean, default: false },
    wishlist: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    savedAddresses: { type: [SavedAddressSchema], default: [] },
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
      index: true,
    },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

export default User;
