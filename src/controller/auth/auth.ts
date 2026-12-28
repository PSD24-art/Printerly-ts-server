import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { AppError } from "../../utils/globalErrorHandler.js";
import { User } from "../../model/User.js";
import createJwt from "../../utils/createJwt.js";
interface LoginBody {
  username?: string;
  password?: string;
}

export const loginHandler = async (req: Request<{}, {}, LoginBody>, res: Response, next: NextFunction) => {
  const { username, password } = req.body;
  const trimmedUsername = username?.trim();

  if (!trimmedUsername || !password) {
    throw new AppError("Email or mobile number and password are required", 400);
  }

  const isEmail = trimmedUsername.includes("@");

  let user;

  if (isEmail) {
    user = await User.findOne({ email: trimmedUsername.toLowerCase() });
  } else {
    const cleanedMobile = Number(trimmedUsername.trim());

    if (Number.isNaN(cleanedMobile)) {
      throw new AppError("Please enter a valid email or mobile number", 400);
    }

    user = await User.findOne({ mobile: cleanedMobile });
  }

  if (!user) {
    throw new AppError("No user found, check your credentials and try again", 404);
  }

  const isSame = await bcrypt.compare(password, user.password);

  if (!isSame) {
    throw new AppError("Invalid Password", 400);
  }

  const tokenPayload = {
    id: user._id,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
  };

  const token = createJwt(tokenPayload);

  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    domain: process.env.NODE_ENV === "production" ? ".printerly.in" : undefined,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });

  res.status(200).json({
    user: tokenPayload,
    success: true,
    message: `${user.role.charAt(0).toUpperCase() + user.role.slice(1)} logged in successfully!`,
  });
};

export const logoutHandler = async (req: Request<{}, {}, LoginBody>, res: Response, next: NextFunction) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  });

  res.status(200).json({ message: "Logged out successfully" });
};
