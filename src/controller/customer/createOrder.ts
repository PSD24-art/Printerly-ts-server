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

export const createOrder = async (req: Request, res: Response) => {
  const { shopId } = req.body;

  // 1. Validate shopId
  if (!shopId || !mongoose.isValidObjectId(shopId)) {
    throw new AppError("Invalid or missing shop ID", 400);
  }

  const customerId = req.user?.id;

  const files = req.files as Express.Multer.File[];

  if (!files || files.length === 0) {
    throw new AppError("No file uploads found", 400);
  }

  // 2. Find active shop
  const shop = await Shop.findOne({
    _id: shopId,
    isActive: true,
  });

  if (!shop) {
    throw new AppError("No active shop found", 404);
  }

  // 3. Parse print settings
  let printSettings;

  if (typeof req.body.printSettings === "string") {
    try {
      printSettings = JSON.parse(req.body.printSettings);
    } catch {
      throw new AppError("Invalid printSettings JSON", 400);
    }
  } else {
    printSettings = req.body.printSettings;
  }

  const printConfig: PrintConfig = {
    copies: printSettings.copies,
    colorMode: printSettings.colorMode,
    pageSize: printSettings.pageSize,
    printSide: printSettings.printSide,
    lamination: printSettings.lamination,
    binding: printSettings.binding,
  };

  // 4. Count PDF pages
  const pdfData: PageCountResult[] = await countPages(files);

  // Reject the entire order if any PDF fails processing
  if (pdfData.length !== files.length || pdfData.some((item) => item.pages === undefined || item.pages <= 0)) {
    throw new AppError("Unable to process one or more PDF files", 400);
  }

  // Associate results by index to avoid duplicate filename issues
  const totalPages = pdfData.reduce((total, item) => total + item.pages!, 0);

  // 5. Calculate price
  const totalPrice = calculatePrice(totalPages, printConfig, shop.pricing);

  // Generate order ID before uploading files
  const orderId = new mongoose.Types.ObjectId();

  // Track successful S3 uploads for compensation
  const uploadedKeys: string[] = [];

  try {
    // 6. Upload PDFs to S3
    const uploadResults = await Promise.allSettled(
      files.map(async (file, index) => {
        const pdfInfo = pdfData[index];

        if (!pdfInfo || pdfInfo.pages === undefined) {
          throw new AppError(`Could not determine pages for ${file.originalname}`, 400);
        }

        const key = `orders/${orderId.toString()}/${crypto.randomUUID()}.pdf`;
        await uploadFileToS3(file, key);

        // Track only successfully completed uploads
        uploadedKeys.push(key);

        return {
          originalName: file.originalname,
          orderId,
          uploadedBy: customerId,
          storageKey: key,
          fileType: file.mimetype,
          fileSize: file.size,
          pages: pdfInfo.pages!,
        };
      }),
    );

    // Check whether any upload failed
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

    const orderResult: { order: IOrder | null } = {
      order: null,
    };

    try {
      await session.withTransaction(async () => {
        // Insert file metadata
        const createdFiles = await File.insertMany(uploadedFiles, { session });

        if (createdFiles.length !== uploadedFiles.length) {
          throw new AppError("File save failed", 500);
        }

        const fileIds = createdFiles.map((file) => file._id);

        // Create order within the same transaction
        const [createdOrder] = await Order.create(
          [
            {
              _id: orderId,

              customer: customerId,

              shop: shopId,

              files: fileIds,

              status: "Pending",

              printSettings: {
                totalPages,
                copies: printConfig.copies,
                colorMode: printConfig.colorMode,
                pageSize: printConfig.pageSize,
                printSide: printConfig.printSide,
                binding: printConfig.binding,
                lamination: printConfig.lamination,
              },

              totalPrice,

              paymentStatus: "pending",

              deliveryType: "pickup",
            },
          ],
          { session },
        );
        if (!createdOrder) {
          throw new AppError("Unable to create order", 500);
        }
        orderResult.order = createdOrder;
      });
    } finally {
      await session.endSession();
    }

    // 8. Notify shop AFTER successful transaction commit
    const io = req.app.get("io") as Server | undefined;

    if (io && orderResult.order) {
      io.to(`shop:${shop._id.toString()}`).emit("new-order", {
        orderId: orderResult.order._id.toString(),
        shopId: shop._id.toString(),
      });
    }

    // 9. Send response
    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      order: orderResult.order,
    });
  } catch (error) {
    // 10. Compensating action: clean up S3 uploads
    if (uploadedKeys.length > 0) {
      const cleanupResults = await Promise.allSettled(uploadedKeys.map((key) => deleteFileFromS3(key)));

      cleanupResults.forEach((result, index) => {
        if (result.status === "rejected") {
          console.error(`S3 cleanup failed for ${uploadedKeys[index]}`, result.reason);
        }
      });
    }

    // Forward original error to global error handler
    throw error;
  }
};

export default createOrder;
