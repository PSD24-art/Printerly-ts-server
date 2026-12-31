import type { Request, Response } from "express";
import mongoose from "mongoose";
import type { Server } from "socket.io";

import { AppError } from "../../utils/globalErrorHandler.js";
import Shop from "../../model/Shop.js";
import Order, { type IOrder } from "../../model/Order.js";
import File from "../../model/File.js";

import { countPages, type PageCountResult } from "../../utils/countPdfPages.js";
import calculatePrice, { type PrintConfig } from "../../utils/calculateTotalPrice.js";

import { uploadFileToS3, deleteFileFromS3 } from "../../services/s3.services.js";

interface IncomingFileSettings {
  originalName: string;
  totalPages: number;
  copies: number;
  colorMode: "black_white" | "color";
  pageSize: "A4" | "A3" | "Letter";
  printSide: "single" | "double";
}

export const createOrder = async (req: Request, res: Response) => {
  const { shopId } = req.body;
  const customerId = req.user?.id;

  const files = req.files as Express.Multer.File[];

  // 1. Validate request
  if (!shopId || !mongoose.isValidObjectId(shopId)) {
    throw new AppError("Invalid or missing shop ID", 400);
  }

  if (!customerId || !mongoose.isValidObjectId(customerId)) {
    throw new AppError("Invalid customer", 401);
  }

  if (!files || files.length === 0) {
    throw new AppError("No file uploads found", 400);
  }

  if (files.length > 8) {
    throw new AppError("Maximum 8 PDF files are allowed", 400);
  }

  // 2. Find active shop
  const shop = await Shop.findOne({
    _id: shopId,
    isActive: true,
  });

  if (!shop) {
    throw new AppError("No active shop found", 404);
  }

  // 3. Parse per-file print settings
  let fileSettings: IncomingFileSettings[];

  try {
    fileSettings =
      typeof req.body.fileSettings === "string" ? JSON.parse(req.body.fileSettings) : req.body.fileSettings;
  } catch {
    throw new AppError("Invalid fileSettings JSON", 400);
  }

  if (!Array.isArray(fileSettings)) {
    throw new AppError("File settings must be an array", 400);
  }

  if (fileSettings.length !== files.length) {
    throw new AppError("Each uploaded PDF must have its own print settings", 400);
  }

  // Validate and normalize each file's settings
  const validatedSettings: PrintConfig[] = fileSettings.map((settings, index) => {
    if (!settings || typeof settings !== "object") {
      throw new AppError(`Invalid settings for PDF ${index + 1}`, 400);
    }

    if (settings.originalName && settings.originalName !== files[index]?.originalname) {
      throw new AppError(`File settings do not match PDF ${index + 1}`, 400);
    }

    if (!Number.isInteger(settings.copies) || settings.copies < 1 || settings.copies > 100) {
      throw new AppError(`Invalid copies value for PDF ${index + 1}`, 400);
    }

    if (!["black_white", "color"].includes(settings.colorMode)) {
      throw new AppError(`Invalid colour mode for PDF ${index + 1}`, 400);
    }

    if (!["A4", "A3", "Letter"].includes(settings.pageSize)) {
      throw new AppError(`Invalid paper size for PDF ${index + 1}`, 400);
    }

    if (!["single", "double"].includes(settings.printSide)) {
      throw new AppError(`Invalid print side for PDF ${index + 1}`, 400);
    }

    return {
      copies: settings.copies,
      colorMode: settings.colorMode,
      pageSize: settings.pageSize,
      printSide: settings.printSide,
      binding: false,
      lamination: false,
    };
  });

  // 4. Count pages for all PDFs
  const pdfData: PageCountResult[] = await countPages(files);

  if (
    pdfData.length !== files.length ||
    pdfData.some((item) => item.pages === undefined || !Number.isInteger(item.pages) || item.pages <= 0)
  ) {
    throw new AppError("Unable to process one or more PDF files", 400);
  }

  // 5. Calculate price independently for each PDF
  const orderFilesData = files.map((file, index) => {
    const pdfInfo = pdfData[index];
    const printConfig = validatedSettings[index];

    if (!pdfInfo || !printConfig) {
      throw new AppError(`Unable to process ${file.originalname}`, 400);
    }

    const totalPages = pdfInfo.pages!;

    const price = calculatePrice(totalPages, printConfig, shop.pricing);

    return {
      file,
      totalPages,
      printConfig,
      price,
    };
  });

  // Combined order price
  const totalPrice = orderFilesData.reduce((total, item) => total + item.price, 0);

  const orderId = new mongoose.Types.ObjectId();

  // Track successful uploads for compensation
  const uploadedKeys: string[] = [];

  //ADDED AWS S3 folder env for dev and prod server
  const AWS_FOLDER_NAME: string = process.env.AWS_FOLDER_NAME || "";
  if (!AWS_FOLDER_NAME) throw new AppError("No AWS folder name provided", 500);

  try {
    // 6. Upload PDFs to S3
    const uploadResults = await Promise.allSettled(
      orderFilesData.map(async (item) => {
        const key = `${AWS_FOLDER_NAME}/${orderId.toString()}/${crypto.randomUUID()}.pdf`;

        await uploadFileToS3(item.file, key);

        uploadedKeys.push(key);

        return {
          originalName: item.file.originalname,
          orderId,
          uploadedBy: customerId,
          storageKey: key,
          fileType: item.file.mimetype,
          fileSize: item.file.size,
          pages: item.totalPages,
        };
      }),
    );

    const failedUpload = uploadResults.find((result) => result.status === "rejected");

    if (failedUpload?.status === "rejected") {
      throw failedUpload.reason;
    }

    const uploadedFiles = uploadResults.map((result) => {
      if (result.status !== "fulfilled") {
        throw new AppError("File upload failed", 500);
      }

      return result.value;
    });

    // 7. MongoDB transaction
    const session = await mongoose.startSession();

    let createdOrder: IOrder | null = null;

    try {
      await session.withTransaction(async () => {
        const createdFiles = await File.insertMany(uploadedFiles, { session });

        if (createdFiles.length !== uploadedFiles.length) {
          throw new AppError("File save failed", 500);
        }

        // Pair each File document with its corresponding settings
        const orderFileEntries = createdFiles.map((createdFile, index) => {
          const item = orderFilesData[index];

          if (!item) {
            throw new AppError("Unable to associate PDF settings", 500);
          }

          return {
            file: createdFile._id,
            printSettings: {
              totalPages: item.totalPages,
              copies: item.printConfig.copies,
              colorMode: item.printConfig.colorMode,
              pageSize: item.printConfig.pageSize,
              printSide: item.printConfig.printSide,
              binding: false,
              lamination: false,
            },
          };
        });

        const [order] = await Order.create(
          [
            {
              _id: orderId,
              customer: customerId,
              shop: shopId,
              files: orderFileEntries,
              status: "Pending",
              totalPrice,
              paymentStatus: "pending",
              deliveryType: "pickup",
            },
          ],
          { session },
        );

        if (!order) {
          throw new AppError("Unable to create order", 500);
        }

        createdOrder = order;
      });
    } finally {
      await session.endSession();
    }

    // 8. Notify shop after successful transaction
    const io = req.app.get("io") as Server | undefined;

    if (io && createdOrder) {
      io.to(`shop:${shop._id.toString()}`).emit("new-order", {
        orderId: orderId.toString(),
        shopId: shop._id.toString(),
      });
    }

    // 9. Send response
    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      order: createdOrder,
    });
  } catch (error) {
    // 10. Compensate for failed database operations/uploads
    if (uploadedKeys.length > 0) {
      const cleanupResults = await Promise.allSettled(uploadedKeys.map((key) => deleteFileFromS3(key)));

      cleanupResults.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error(`S3 cleanup failed for ${uploadedKeys[index]}`, result.reason);
        }
      });
    }

    throw error;
  }
};

export default createOrder;
