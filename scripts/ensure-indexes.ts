import mongoose from "mongoose";
import Product from "@/models/Product";
import Order from "@/models/Order";
import User from "@/models/User";
import Review from "@/models/Review";
import DiscountCode from "@/models/DiscountCode";
import ReturnRequest from "@/models/ReturnRequest";
import BackInStockAlert from "@/models/BackInStockAlert";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";

const MODELS = [
  { name: "Product", model: Product },
  { name: "Order", model: Order },
  { name: "User", model: User },
  { name: "Review", model: Review },
  { name: "DiscountCode", model: DiscountCode },
  { name: "ReturnRequest", model: ReturnRequest },
  { name: "BackInStockAlert", model: BackInStockAlert },
  { name: "NewsletterSubscriber", model: NewsletterSubscriber },
] as const;

async function main() {
  const uri = (process.env.MONGODB_URI || "").trim();
  if (!uri) {
    console.error("Error: MONGODB_URI environment variable is not set.");
    process.exit(1);
  }

  console.log("Connecting to MongoDB to synchronize indexes...");
  await mongoose.connect(uri, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    for (const { name, model } of MODELS) {
      const dropped = await model.syncIndexes();
      console.log(
        `[OK] ${name}: indexes synchronized${
          dropped.length > 0 ? ` (dropped: ${dropped.join(", ")})` : ""
        }`
      );
    }
    console.log("All MongoDB indexes synchronized successfully.");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to synchronize MongoDB indexes:", err);
  process.exit(1);
});
