import mongoose, { Schema, Document, Model } from "mongoose";
import { SITE_CONFIG } from "@/lib/site-config";

export interface ISizeStock {
  size: string;
  stock: number;
}

export interface IProductVariantImages {
  speaker?: string;
  side?: string;
  top?: string;
  onFoot?: string;
}

export interface IProductVariant {
  colorName: string;
  colorHex: string;
  sizes: ISizeStock[];
  images?: IProductVariantImages;
}

export interface IProduct extends Document {
  productCode: string;
  name: string;
  slug: string;
  collectionName: string;
  category: "Men" | "Women" | "Unisex";
  style: string;
  priceGHS: number;
  description: string;
  details: string[];
  images: {
    speaker: string;
    side: string;
    top: string;
    onFoot?: string;
  };
  variants: IProductVariant[];
  availableStores: string[];
  flags: {
    isNewArrival: boolean;
    isBestSeller: boolean;
    isFeatured: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const SizeStockSchema = new Schema<ISizeStock>(
  {
    size: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const VariantImagesSchema = new Schema<IProductVariantImages>(
  {
    speaker: { type: String, trim: true },
    side: { type: String, trim: true },
    top: { type: String, trim: true },
    onFoot: { type: String, trim: true },
  },
  { _id: false }
);

const VariantSchema = new Schema<IProductVariant>(
  {
    colorName: { type: String, required: true, trim: true },
    colorHex: { type: String, required: true, trim: true },
    sizes: { type: [SizeStockSchema], required: true, default: [] },
    images: { type: VariantImagesSchema, required: false },
  },
  { _id: false }
);

const ProductSchema = new Schema<IProduct>(
  {
    productCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    collectionName: { type: String, required: true, trim: true, index: true },
    category: {
      type: String,
      required: true,
      enum: ["Men", "Women", "Unisex"],
      index: true,
    },
    style: { type: String, required: true, trim: true, index: true },
    priceGHS: { type: Number, required: true, min: 0 },
    description: { type: String, required: true, trim: true },
    details: { type: [String], default: [] },
    images: {
      speaker: { type: String, required: true },
      side: { type: String, required: true },
      top: { type: String, required: true },
      onFoot: { type: String, trim: true },
    },
    variants: { type: [VariantSchema], required: true, default: [] },
    availableStores: {
      type: [String],
      default: () => SITE_CONFIG.stores.map((s) => s.id),
      index: true,
    },
    flags: {
      isNewArrival: { type: Boolean, default: false, index: true },
      isBestSeller: { type: Boolean, default: false, index: true },
      isFeatured: { type: Boolean, default: false, index: true },
    },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", productCode: "text", collectionName: "text", style: "text" });

const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);

export default Product;
