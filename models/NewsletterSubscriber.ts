import mongoose, { Schema, Document, Model } from "mongoose";

export interface INewsletterSubscriber extends Document {
  email: string;
  status: "subscribed" | "unsubscribed";
  consentVersion: string;
  consentedAt: Date;
  subscribedAt: Date;
  unsubscribedAt?: Date;
}

const NewsletterSubscriberSchema = new Schema<INewsletterSubscriber>({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  },
  status: {
    type: String,
    enum: ["subscribed", "unsubscribed"],
    default: "subscribed",
    index: true,
  },
  consentVersion: { type: String, default: "2026-04-act843" },
  consentedAt: { type: Date, default: Date.now },
  subscribedAt: { type: Date, default: Date.now },
  unsubscribedAt: { type: Date },
});

const NewsletterSubscriber: Model<INewsletterSubscriber> =
  mongoose.models.NewsletterSubscriber ||
  mongoose.model<INewsletterSubscriber>(
    "NewsletterSubscriber",
    NewsletterSubscriberSchema
  );

export default NewsletterSubscriber;
