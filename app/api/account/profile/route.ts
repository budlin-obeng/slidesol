import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import Product from "@/models/Product";
import DiscountCode from "@/models/DiscountCode";
import { getSession } from "@/lib/auth";

const MAX_SAVED_ADDRESSES = 10;
const MAX_WISHLIST_ITEMS = 100;

const MAX_DAYS_BY_MONTH: Record<number, number> = {
  1: 31,
  2: 29,
  3: 31,
  4: 30,
  5: 31,
  6: 30,
  7: 31,
  8: 31,
  9: 30,
  10: 31,
  11: 30,
  12: 31,
};

function isValidMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= (MAX_DAYS_BY_MONTH[month] ?? 31);
}

const addressSchema = z.object({
  label: z.string().trim().min(1).max(60),
  country: z.string().trim().min(2).max(80),
  region: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().min(2).max(100),
  landmarkOrGps: z.string().trim().max(200).optional().default(""),
  streetAddress: z.string().trim().max(200).optional().default(""),
  postalCode: z.string().trim().max(30).optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  birthday: z
    .object({
      month: z.number().int().min(1).max(12),
      day: z.number().int().min(1).max(31),
    })
    .optional(),
});

const mergeWishlistSchema = z.object({
  action: z.literal("merge_wishlist"),
  productIds: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  productCodes: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
});

export async function GET() {
  const session = await getSession();
  if (!session || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      birthdayBenefit: {
        eligible: false,
        code: null,
        used: false,
        expiresAt: null,
      },
    });
  }

  try {
    await connectDB();
    const user = await User.findById(session.userId)
      .select("-passwordHash")
      .populate("wishlist", "-__v")
      .lean();

    if (!user || (user.tokenVersion ?? 0) !== session.tokenVersion) {
      return NextResponse.json({
        authenticated: false,
        user: null,
        birthdayBenefit: {
          eligible: false,
          code: null,
          used: false,
          expiresAt: null,
        },
      });
    }

    const now = new Date();
    const year = now.getUTCFullYear();
    const startOfYear = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    const startOfNextYear = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
    const currentMonth = now.getUTCMonth() + 1;
    const isBirthdayMonth = Boolean(
      user.birthday && user.birthday.month === currentMonth
    );

    const birthdayCode = await DiscountCode.findOne({
      userId: user._id,
      isBirthdayCode: true,
      $or: [
        { birthdayYear: year },
        {
          birthdayYear: { $exists: false },
          createdAt: { $gte: startOfYear, $lt: startOfNextYear },
        },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      authenticated: true,
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone ?? "",
        birthday: user.birthday,
        birthdayLocked: Boolean(user.birthdayLocked || user.birthday?.month),
        wishlist: user.wishlist ?? [],
        savedAddresses: user.savedAddresses ?? [],
        role: user.role,
      },
      birthdayBenefit: {
        eligible: isBirthdayMonth,
        code: birthdayCode?.code || null,
        used: birthdayCode
          ? birthdayCode.usedCount >= birthdayCode.usageLimit
          : false,
        expiresAt: birthdayCode?.expiresAt || null,
      },
    });
  } catch {
    return NextResponse.json({
      authenticated: false,
      user: null,
      birthdayBenefit: {
        eligible: false,
        code: null,
        used: false,
        expiresAt: null,
      },
    });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    let body: Record<string, unknown>;
    try {
      const parsedBody: unknown = await request.json();
      if (
        !parsedBody ||
        typeof parsedBody !== "object" ||
        Array.isArray(parsedBody)
      ) {
        return NextResponse.json(
          { error: "Invalid request payload." },
          { status: 400 }
        );
      }
      body = parsedBody as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const KNOWN_ACTIONS = new Set([
      "toggle_wishlist",
      "merge_wishlist",
      "claim_birthday_code",
      "add_address",
      "remove_address",
      "set_default_address",
    ]);
    if (
      body.action !== undefined &&
      (typeof body.action !== "string" || !KNOWN_ACTIONS.has(body.action))
    ) {
      return NextResponse.json(
        { error: "Invalid profile action." },
        { status: 400 }
      );
    }

    await connectDB();
    const user = await User.findById(session.userId);
    if (!user || (user.tokenVersion ?? 0) !== session.tokenVersion) {
      return NextResponse.json({ error: "Session expired." }, { status: 401 });
    }

    if (body.action === "claim_birthday_code") {
      const now = new Date();
      const currentYear = now.getUTCFullYear();
      const currentMonth = now.getUTCMonth() + 1;
      if (!user.birthday || user.birthday.month !== currentMonth) {
        return NextResponse.json(
          {
            error:
              "Your 10% birthday benefit becomes claimable during your birthday month.",
          },
          { status: 400 }
        );
      }

      if (!user.birthdayLocked) {
        user.birthdayLocked = true;
        await user.save();
      }

      // Limit birthday claims to at most 1 per UTC calendar year
      const startOfYear = new Date(Date.UTC(currentYear, 0, 1, 0, 0, 0, 0));
      const startOfNextYear = new Date(
        Date.UTC(currentYear + 1, 0, 1, 0, 0, 0, 0)
      );

      const findExistingThisYear = () =>
        DiscountCode.findOne({
          userId: user._id,
          isBirthdayCode: true,
          $or: [
            { birthdayYear: currentYear },
            {
              birthdayYear: { $exists: false },
              createdAt: { $gte: startOfYear, $lt: startOfNextYear },
            },
          ],
        }).sort({ createdAt: -1 });

      const existingThisYear = await findExistingThisYear();

      if (existingThisYear) {
        if (
          existingThisYear.isActive &&
          new Date(existingThisYear.expiresAt) >= now
        ) {
          return NextResponse.json({
            code: existingThisYear.code,
            expiresAt: existingThisYear.expiresAt,
          });
        }
        return NextResponse.json(
          {
            error:
              "You have already claimed your birthday benefit for this calendar year.",
          },
          { status: 400 }
        );
      }

      const expiresAt = new Date(
        Date.UTC(currentYear, 11, 31, 23, 59, 59, 999)
      );

      let created = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = `BDAY-${currentYear}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        try {
          created = await DiscountCode.create({
            code,
            discountPercent: 10,
            isBirthdayCode: true,
            birthdayYear: currentYear,
            userId: user._id,
            expiresAt,
            usageLimit: 1,
            usedCount: 0,
            isActive: true,
          });
          break;
        } catch (createErr: unknown) {
          const mongoErr = createErr as {
            code?: number;
            keyPattern?: Record<string, unknown>;
            keyValue?: Record<string, unknown>;
          };
          if (mongoErr?.code === 11000) {
            const isCodeCollisionOnly =
              Boolean(mongoErr.keyPattern?.code || mongoErr.keyValue?.code) &&
              !mongoErr.keyPattern?.birthdayYear &&
              !mongoErr.keyPattern?.userId;
            if (isCodeCollisionOnly && attempt < 4) {
              continue;
            }
            const winner = await findExistingThisYear();
            if (winner) {
              if (winner.isActive && new Date(winner.expiresAt) >= now) {
                return NextResponse.json({
                  code: winner.code,
                  expiresAt: winner.expiresAt,
                });
              }
              return NextResponse.json(
                {
                  error:
                    "You have already claimed your birthday benefit for this calendar year.",
                },
                { status: 400 }
              );
            }
          }
          throw createErr;
        }
      }

      if (!created) {
        return NextResponse.json(
          { error: "Unable to generate birthday code. Please try again." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        code: created.code,
        expiresAt: created.expiresAt,
      });
    }

    if (body.action === "toggle_wishlist") {
      if (
        typeof body.productId !== "string" ||
        !mongoose.Types.ObjectId.isValid(body.productId)
      ) {
        return NextResponse.json(
          { error: "Invalid product identifier." },
          { status: 400 }
        );
      }

      const targetId = body.productId;
      const exists = user.wishlist.some((id) => String(id) === targetId);
      if (exists) {
        user.wishlist = user.wishlist.filter((id) => String(id) !== targetId);
      } else {
        const productExists = await Product.exists({ _id: targetId });
        if (!productExists) {
          return NextResponse.json(
            { error: "Slipper not found." },
            { status: 404 }
          );
        }
        if (user.wishlist.length >= MAX_WISHLIST_ITEMS) {
          return NextResponse.json(
            { error: `Wishlist is limited to ${MAX_WISHLIST_ITEMS} items.` },
            { status: 400 }
          );
        }
        user.wishlist.push(new mongoose.Types.ObjectId(targetId));
      }
      await user.save();
      return NextResponse.json({ wishlist: user.wishlist });
    }

    if (body.action === "merge_wishlist") {
      const parsedMerge = mergeWishlistSchema.safeParse(body);
      if (!parsedMerge.success) {
        return NextResponse.json(
          { error: "Invalid wishlist items." },
          { status: 400 }
        );
      }

      const combined = [
        ...(parsedMerge.data.productIds ?? []),
        ...(parsedMerge.data.productCodes ?? []),
      ];

      const validObjectIds = combined.filter((val) =>
        mongoose.Types.ObjectId.isValid(val)
      );
      const possibleCodes = combined
        .filter((val) => !mongoose.Types.ObjectId.isValid(val))
        .map((val) => val.toUpperCase());

      if (validObjectIds.length > 0 || possibleCodes.length > 0) {
        const orClauses: Record<string, unknown>[] = [];
        if (validObjectIds.length > 0) {
          orClauses.push({ _id: { $in: validObjectIds } });
        }
        if (possibleCodes.length > 0) {
          orClauses.push({ productCode: { $in: possibleCodes } });
        }

        const matchedProducts = await Product.find({ $or: orClauses })
          .select("_id")
          .lean();

        const existingSet = new Set(user.wishlist.map((id) => String(id)));
        for (const prod of matchedProducts) {
          const idStr = String(prod._id);
          if (
            !existingSet.has(idStr) &&
            user.wishlist.length < MAX_WISHLIST_ITEMS
          ) {
            user.wishlist.push(new mongoose.Types.ObjectId(idStr));
            existingSet.add(idStr);
          }
        }
        await user.save();
      }

      return NextResponse.json({ wishlist: user.wishlist });
    }

    if (body.action === "add_address") {
      if (user.savedAddresses.length >= MAX_SAVED_ADDRESSES) {
        return NextResponse.json(
          {
            error: `You can store up to ${MAX_SAVED_ADDRESSES} saved addresses. Remove one before adding another.`,
          },
          { status: 400 }
        );
      }

      const parsedAddr = addressSchema.safeParse(body.address);
      if (!parsedAddr.success) {
        return NextResponse.json(
          { error: "Please provide valid address fields." },
          { status: 400 }
        );
      }

      if (parsedAddr.data.isDefault) {
        user.savedAddresses.forEach((a) => {
          a.isDefault = false;
        });
      }

      user.savedAddresses.push(parsedAddr.data);
      await user.save();
      return NextResponse.json({ savedAddresses: user.savedAddresses });
    }

    if (body.action === "remove_address") {
      if (
        typeof body.addressId !== "string" ||
        !mongoose.Types.ObjectId.isValid(body.addressId)
      ) {
        return NextResponse.json(
          { error: "Invalid address identifier." },
          { status: 400 }
        );
      }
      const existed = user.savedAddresses.some(
        (a) => String(a._id) === body.addressId
      );
      if (!existed) {
        return NextResponse.json(
          { error: "Saved address not found." },
          { status: 404 }
        );
      }
      user.savedAddresses = user.savedAddresses.filter(
        (a) => String(a._id) !== body.addressId
      );
      await user.save();
      return NextResponse.json({ savedAddresses: user.savedAddresses });
    }

    if (body.action === "set_default_address") {
      if (
        typeof body.addressId !== "string" ||
        !mongoose.Types.ObjectId.isValid(body.addressId)
      ) {
        return NextResponse.json(
          { error: "Invalid address identifier." },
          { status: 400 }
        );
      }
      const targetExists = user.savedAddresses.some(
        (a) => String(a._id) === body.addressId
      );
      if (!targetExists) {
        return NextResponse.json(
          { error: "Saved address not found." },
          { status: 404 }
        );
      }
      user.savedAddresses.forEach((a) => {
        a.isDefault = String(a._id) === body.addressId;
      });
      await user.save();
      return NextResponse.json({ savedAddresses: user.savedAddresses });
    }

    // Standard profile update (strictly whitelisted)
    const parsedProfile = profileUpdateSchema.safeParse(body);
    if (!parsedProfile.success) {
      return NextResponse.json(
        { error: "Please provide valid profile details." },
        { status: 400 }
      );
    }

    if (typeof parsedProfile.data.fullName === "string") {
      user.fullName = parsedProfile.data.fullName;
    }
    if (typeof parsedProfile.data.phone === "string") {
      user.phone = parsedProfile.data.phone;
    }

    if (parsedProfile.data.birthday) {
      const { month, day } = parsedProfile.data.birthday;
      if (!isValidMonthDay(month, day)) {
        return NextResponse.json(
          { error: "Please enter a valid calendar date for your birthday." },
          { status: 400 }
        );
      }

      const alreadyHasBirthday = Boolean(
        user.birthday && user.birthday.month && user.birthday.day
      );
      const isSameAsExisting =
        alreadyHasBirthday &&
        user.birthday?.month === month &&
        user.birthday?.day === day;

      if ((user.birthdayLocked || alreadyHasBirthday) && !isSameAsExisting) {
        return NextResponse.json(
          {
            error:
              "Your birthday is locked once set. Contact SLIDESOL Client Services if you need an adjustment.",
          },
          { status: 400 }
        );
      }

      user.birthday = { month, day };
      user.birthdayLocked = true;
    }

    await user.save();
    return NextResponse.json({
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        birthday: user.birthday,
        birthdayLocked: Boolean(user.birthdayLocked),
      },
    });
  } catch (error) {
    console.error("Profile update error:", error);
    return NextResponse.json(
      { error: "Unable to update profile." },
      { status: 400 }
    );
  }
}
