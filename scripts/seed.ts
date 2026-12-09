import mongoose from "mongoose";
import { connectDB } from "../lib/db";
import Product from "../models/Product";
import User from "../models/User";
import DiscountCode from "../models/DiscountCode";
import Order, { TRACKING_STAGES } from "../models/Order";
import { SEED_PRODUCTS } from "../lib/seed-data";

/**
 * Offline CLI database seed script. Never exposed over HTTP.
 * Run with: npx tsx scripts/seed.ts
 */
async function main() {
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.STRICT_PRODUCTION_KEYS === "true" ||
    process.env.VERCEL_ENV === "production";

  if (isProduction && process.env.ALLOW_PRODUCTION_SEED !== "true") {
    throw new Error(
      "Refusing to run seed in production without ALLOW_PRODUCTION_SEED=true."
    );
  }

  await connectDB();

  // 1. Insert the luxury slipper models without overwriting live prices or stock
  const seededProducts = [];
  for (const item of SEED_PRODUCTS) {
    const doc = await Product.findOneAndUpdate(
      { productCode: item.productCode },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
    seededProducts.push(doc);
  }

  // 2. Ensure default Admin account record exists (Clerk-managed, no local password)
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@slidesol.com")
    .toLowerCase()
    .trim();
  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      fullName: "SLIDESOL Atelier Admin",
      email: adminEmail,
      passwordHash: "",
      phone: "+233551234567",
      role: "admin",
      tokenVersion: 0,
    });
  }

  // 3-5. Demo customer, sample discounts, and sample Paid orders are non-production only
  if (!isProduction) {
    const customerEmail = "abena@example.com";
    let customer = await User.findOne({ email: customerEmail });
    if (!customer) {
      const now = new Date();
      customer = await User.create({
        fullName: "Abena Mensah",
        email: customerEmail,
        passwordHash: "",
        phone: "+233244556677",
        birthday: { month: now.getMonth() + 1, day: now.getDate() },
        birthdayLocked: true,
        wishlist: [seededProducts[0]._id, seededProducts[3]._id],
        savedAddresses: [
          {
            label: "East Legon Residence",
            country: "Ghana",
            region: "Greater Accra",
            city: "East Legon, Accra",
            landmarkOrGps: "Near A&C Mall · GD-112-8410",
            isDefault: true,
          },
        ],
        role: "customer",
        tokenVersion: 0,
      });
    }

    const oneYearOut = new Date();
    oneYearOut.setFullYear(oneYearOut.getFullYear() + 1);

    await DiscountCode.findOneAndUpdate(
      { code: "SLIDESOL10" },
      {
        $setOnInsert: {
          code: "SLIDESOL10",
          discountPercent: 10,
          isBirthdayCode: false,
          expiresAt: oneYearOut,
          usageLimit: 500,
          usedCount: 0,
          isActive: true,
        },
      },
      { upsert: true }
    );

    await DiscountCode.findOneAndUpdate(
      { code: "ATELIER15" },
      {
        $setOnInsert: {
          code: "ATELIER15",
          discountPercent: 15,
          isBirthdayCode: false,
          expiresAt: oneYearOut,
          usageLimit: 100,
          usedCount: 0,
          isActive: true,
        },
      },
      { upsert: true }
    );

    const existingSampleOrder = await Order.findOne({
      orderNumber: "SLD-2026-1042",
    });
    if (!existingSampleOrder && seededProducts.length >= 3) {
      const now = new Date();
      await Order.create({
        orderNumber: "SLD-2026-1042",
        userId: customer._id,
        customer: {
          fullName: "Abena Mensah",
          email: customerEmail,
          phone: "+233244556677",
          whatsapp: "+233244556677",
        },
        shippingAddress: {
          country: "Ghana",
          region: "Greater Accra",
          city: "East Legon, Accra",
          landmarkOrGps: "Near A&C Mall · GD-112-8410",
        },
        courier: "Speedaf",
        trackingNumber: "SPD-GH-8849201",
        estimatedDelivery: "1–2 business days",
        trackingTimeline: TRACKING_STAGES.map((stage, i) => ({
          stage,
          note:
            i <= 4
              ? stage === "Shipped"
                ? "Handed to Speedaf Accra hub."
                : `${stage} completed.`
              : "",
          timestamp: new Date(
            now.getTime() - (5 - Math.min(i, 5)) * 3600 * 1000
          ),
          completed: i <= 4,
        })),
        items: [
          {
            productId: seededProducts[0]._id,
            productCode: seededProducts[0].productCode,
            name: seededProducts[0].name,
            slug: seededProducts[0].slug,
            image: seededProducts[0].images.speaker,
            color: "Coffee Brown",
            size: "40",
            quantity: 1,
            unitPriceGHS: seededProducts[0].priceGHS,
          },
        ],
        pricing: {
          subtotalGHS: 680,
          discountGHS: 0,
          shippingFeeGHS: 40,
          totalGHS: 720,
          displayCurrency: "GHS",
          exchangeRateUsed: 1,
        },
        payment: {
          status: "Paid",
          paystackReference: "SLD_SEED_1042",
          channel: "mobile_money",
          paidAt: now,
        },
        inventoryDecremented: true,
      });

      await Order.create({
        orderNumber: "SLD-2026-1088",
        customer: {
          fullName: "Kwame Boateng",
          email: "kwame@example.com",
          phone: "+447700900412",
          whatsapp: "+447700900412",
        },
        shippingAddress: {
          country: "United Kingdom",
          city: "London",
          streetAddress: "24 Marylebone High Street",
          postalCode: "W1U 4PQ",
        },
        courier: "DHL",
        trackingNumber: "DHL-9921048821",
        estimatedDelivery: "4–6 business days",
        trackingTimeline: TRACKING_STAGES.map((stage, i) => ({
          stage,
          note:
            i <= 6
              ? stage === "Customs Processing"
                ? "Arrived Heathrow DHL Express gateway."
                : `${stage} completed.`
              : "",
          timestamp: new Date(
            now.getTime() - (7 - Math.min(i, 7)) * 7200 * 1000
          ),
          completed: i <= 6,
        })),
        items: [
          {
            productId: seededProducts[2]._id,
            productCode: seededProducts[2].productCode,
            name: seededProducts[2].name,
            slug: seededProducts[2].slug,
            image: seededProducts[2].images.speaker,
            color: "Espresso",
            size: "43",
            quantity: 1,
            unitPriceGHS: seededProducts[2].priceGHS,
          },
        ],
        pricing: {
          subtotalGHS: 790,
          discountGHS: 79,
          discountCode: "SLIDESOL10",
          shippingFeeGHS: 550,
          totalGHS: 1261,
          displayCurrency: "GBP",
          exchangeRateUsed: 0.051,
        },
        payment: {
          status: "Paid",
          paystackReference: "SLD_SEED_1088",
          channel: "card",
          paidAt: now,
        },
        inventoryDecremented: true,
      });
    }
  }

  console.log(
    JSON.stringify({
      seeded: true,
      productsCount: seededProducts.length,
      sampleOrders: isProduction ? [] : ["SLD-2026-1042", "SLD-2026-1088"],
      sampleDiscounts: isProduction ? [] : ["SLIDESOL10", "ATELIER15"],
    })
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
