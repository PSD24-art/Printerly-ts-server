import type { NextFunction, Request, Response } from "express";
import { User } from "../../model/User.js";
import { AppError } from "../../utils/globalErrorHandler.js";
import bcrypt from "bcryptjs";
import createJwt from "../../utils/createJwt.js";

interface RegisterInterface {
  name?: string;
  email?: string;
  mobile?: number;
  password?: string;
}

const createRegisterHandler = (role: "customer" | "admin") => {
  return async (req: Request<{}, {}, RegisterInterface>, res: Response) => {
    const { name, password, mobile } = req.body;

    if (!name || !password || !mobile) {
      throw new AppError("All fields (name, mobile, password) are mandatory", 400);
    }

    if (String(mobile).length !== 10) {
      throw new AppError("Please enter valid 10 digit mobile number", 400);
    }

    const userExists = await User.findOne({ mobile });
    if (userExists) {
      throw new AppError("User already exists!", 409);
    }

    const hashedPass = await bcrypt.hash(password, 10);

    let user = await User.create({
      name,
      password: hashedPass,
      mobile,
      role,
    });
    if (!user) {
      throw new AppError("Unable to register", 500);
    }
    const userObj = user.toObject();
    const { password: _, ...userWithoutPassword } = userObj;
    const tokenPayload = {
      id: user._id,
      name: user.name,
      mobile: user.mobile,
      role: user.role,
    };

    const token = createJwt(tokenPayload);

    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" ? true : false,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success: true,
      message: `${role.charAt(0).toUpperCase() + role.slice(1)} registered successfully!`,
      user: userWithoutPassword,
    });
  };
};

export const registerCustomer = createRegisterHandler("customer");
export const registerAdmin = createRegisterHandler("admin");
