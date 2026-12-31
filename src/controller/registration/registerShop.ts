import type { Request, Response } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { AppError } from "../../utils/globalErrorHandler.js";
import { User } from "../../model/User.js";
import Shop from "../../model/Shop.js";
import createJwt from "../../utils/createJwt.js";

interface RegisterInterface {
  name: string;
  email: string;
  mobile: number;
  password: string;
  shopName: string;
  address: string;
  location: {
    type: "Point";
    coordinates: number[];
  };
  locationUrl: string;
  openingHours: string;
  services?: string[];
  pricing: {
    blackAndWhite: number;
    colorPrint: number;
    lamination: number;
    binding: number;
  };
  rating?: number;
  documents?: string[];
}

export const registerShop = async (req: Request<{}, {}, RegisterInterface>, res: Response) => {
  const { name, email, password, address, mobile, shopName, location, locationUrl, openingHours, services, pricing } =
    req.body;

  if (
    !name ||
    !password ||
    !mobile ||
    !email ||
    !shopName ||
    !address ||
    !location ||
    !openingHours ||
    !services ||
    !locationUrl ||
    !pricing
  ) {
    throw new AppError("All fields are mandatory", 400);
  }

  // Hash password BEFORE starting the transaction so CPU work doesn't hold DB locks
  const hashedPass = await bcrypt.hash(password, 10);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userExists = await User.findOne({ email }).session(session);
    if (userExists) {
      throw new AppError("User already exists!", 409);
    }

    const [user] = await User.create(
      [
        {
          name,
          email,
          password: hashedPass,
          mobile,
          role: "shopkeeper",
        },
      ],
      { session },
    );

    if (!user) {
      throw new AppError("Unable to register", 500);
    }

    const shopExists = await Shop.findOne({ ownerId: user._id }).session(session);
    if (shopExists) {
      throw new AppError("Shop Already Exists", 409);
    }

    const lastShop = await Shop.findOne().sort({ shopNumber: -1 }).select("shopNumber").session(session);

    const nextShopNumber = (lastShop?.shopNumber ?? 0) + 1;

    const [shop] = await Shop.create(
      [
        {
          shopName,
          ownerId: user._id,
          location,
          locationUrl,
          address,
          openingHours,
          services,
          pricing,
          shopNumber: nextShopNumber,
        },
      ],
      { session },
    );

    if (!shop) {
      throw new AppError("Unable to register shop", 500);
    }

    await session.commitTransaction();

    const tokenPayload = {
      id: user._id,
      name: user.name,
      mobile: user.mobile,
      role: user.role,
    };

    const token = createJwt(tokenPayload);
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success: true,
      message: "Shopkeeper and Shop registered successfully!",
    });
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
