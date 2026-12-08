import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import Product from "@/models/Product";
import ReturnRequest from "@/models/ReturnRequest";
import { requireAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  try {
    await connectDB();

    // Compute day/month boundaries in UTC (Africa/Accra = UTC+0)
    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    const sevenDaysAgo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6)
    );

    const isValidPaidExpr = {
      $and: [
        { $eq: ["$payment.status", "Paid"] },
        { $ne: ["$oversoldRefundRequired", true] },
      ],
    };
    const effectivePaidAtExpr = { $ifNull: ["$payment.paidAt", "$createdAt"] };

    const [orderFacetResult, products, openReturnsCount] = await Promise.all([
      Order.aggregate([
        {
          $facet: {
            summary: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  paidOrdersCount: {
                    $sum: {
                      $cond: [isValidPaidExpr, 1, 0],
                    },
                  },
                  pendingOrdersCount: {
                    $sum: {
                      $cond: [{ $eq: ["$payment.status", "Pending"] }, 1, 0],
                    },
                  },
                  totalRevenueGHS: {
                    $sum: {
                      $cond: [
                        isValidPaidExpr,
                        { $ifNull: ["$pricing.totalGHS", 0] },
                        0,
                      ],
                    },
                  },
                  monthlyRevenueGHS: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            isValidPaidExpr,
                            { $gte: [effectivePaidAtExpr, startOfMonth] },
                          ],
                        },
                        { $ifNull: ["$pricing.totalGHS", 0] },
                        0,
                      ],
                    },
                  },
                  dailyRevenueGHS: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            isValidPaidExpr,
                            { $gte: [effectivePaidAtExpr, startOfToday] },
                          ],
                        },
                        { $ifNull: ["$pricing.totalGHS", 0] },
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            bestSellers: [
              {
                $match: {
                  "payment.status": "Paid",
                  oversoldRefundRequired: { $ne: true },
                },
              },
              { $unwind: "$items" },
              {
                $group: {
                  _id: "$items.productCode",
                  productCode: { $first: "$items.productCode" },
                  name: { $first: "$items.name" },
                  unitsSold: { $sum: "$items.quantity" },
                  revenueGHS: {
                    $sum: {
                      $multiply: ["$items.unitPriceGHS", "$items.quantity"],
                    },
                  },
                },
              },
              { $sort: { unitsSold: -1 } },
              { $limit: 6 },
              {
                $project: {
                  _id: 0,
                  productCode: 1,
                  name: 1,
                  unitsSold: 1,
                  revenueGHS: 1,
                },
              },
            ],
            recentPaid7d: [
              {
                $match: {
                  "payment.status": "Paid",
                  oversoldRefundRequired: { $ne: true },
                  $expr: {
                    $gte: [effectivePaidAtExpr, sevenDaysAgo],
                  },
                },
              },
              {
                $project: {
                  paidAt: effectivePaidAtExpr,
                  totalGHS: "$pricing.totalGHS",
                },
              },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 8 },
            ],
          },
        },
      ]),
      Product.find().select("variants").lean(),
      ReturnRequest.countDocuments({
        status: { $in: ["Requested", "Approved", "In Transit"] },
      }),
    ]);

    const facet = orderFacetResult[0] ?? {
      summary: [],
      bestSellers: [],
      recentPaid7d: [],
      recentOrders: [],
    };

    const summary = facet.summary[0] ?? {
      totalOrders: 0,
      paidOrdersCount: 0,
      pendingOrdersCount: 0,
      totalRevenueGHS: 0,
      monthlyRevenueGHS: 0,
      dailyRevenueGHS: 0,
    };

    // 7-day revenue series in UTC (Africa/Accra = UTC+0) attributed by payment.paidAt
    const dailySeries = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)
      );
      const dayEnd = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate() - i + 1
        )
      );
      const label = dayStart.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
      });
      const revenue = (
        facet.recentPaid7d as Array<{ paidAt: Date; totalGHS?: number }>
      )
        .filter((o) => {
          const d = new Date(o.paidAt);
          return d >= dayStart && d < dayEnd;
        })
        .reduce((sum, o) => sum + (o.totalGHS || 0), 0);
      dailySeries.push({ label, revenueGHS: revenue });
    }

    // Low-stock & out-of-stock SKU count (threshold <= 3)
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalUnitsInStock = 0;

    for (const p of products) {
      for (const v of p.variants) {
        for (const s of v.sizes) {
          totalUnitsInStock += s.stock;
          if (s.stock === 0) outOfStockCount += 1;
          else if (s.stock <= 3) lowStockCount += 1;
        }
      }
    }

    return NextResponse.json(
      {
        metrics: {
          dailyRevenueGHS: summary.dailyRevenueGHS,
          monthlyRevenueGHS: summary.monthlyRevenueGHS,
          totalRevenueGHS: summary.totalRevenueGHS,
          totalOrders: summary.totalOrders,
          paidOrdersCount: summary.paidOrdersCount,
          pendingOrdersCount: summary.pendingOrdersCount,
          totalProducts: products.length,
          totalUnitsInStock,
          lowStockCount,
          outOfStockCount,
          openReturnsCount,
        },
        bestSellers: facet.bestSellers,
        dailySeries,
        recentOrders: facet.recentOrders,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Admin stats error:", error);
    return NextResponse.json(
      { error: "Failed to compute sales metrics." },
      { status: 500 }
    );
  }
}
