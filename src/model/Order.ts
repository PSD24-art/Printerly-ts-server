import { model, Schema, Types } from "mongoose";

type ColorMode = "black_white" | "color";
type PageSize = "A4" | "A3" | "Letter";
type PrintSide = "single" | "double";
type PaymentStatus = "pending" | "paid" | "failed" | "refunded";
type DeliveryType = "pickup" | "delivery";
type Status = "Pending" | "Accepted" | "Printing" | "Completed" | "Rejected";

interface PrintSettings {
  totalPages: number;
  copies: number;
  colorMode: ColorMode;
  pageSize: PageSize;
  printSide: PrintSide;
  binding: boolean;
  lamination: boolean;
}

interface OrderFile {
  file: Types.ObjectId;
  printSettings: PrintSettings;
}

export interface IOrder {
  _id: Types.ObjectId;
  customer: Types.ObjectId;
  shop: Types.ObjectId;
  files: OrderFile[];
  placedAt: Date;
  status: Status;
  totalPrice: number;
  paymentStatus: PaymentStatus;
  deliveryType: DeliveryType;
  notes?: string;
  otp?: number;
}

const printSettingsSchema = new Schema<PrintSettings>(
  {
    totalPages: {
      type: Number,
      required: true,
    },
    copies: {
      type: Number,
      default: 1,
    },
    colorMode: {
      type: String,
      enum: ["black_white", "color"],
      default: "black_white",
    },
    pageSize: {
      type: String,
      enum: ["A4", "A3", "Letter"],
      default: "A4",
    },
    printSide: {
      type: String,
      enum: ["single", "double"],
      default: "single",
    },
    binding: {
      type: Boolean,
      default: false,
    },
    lamination: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false },
);

const orderFileSchema = new Schema<OrderFile>(
  {
    file: {
      type: Schema.Types.ObjectId,
      ref: "File",
      required: true,
    },
    printSettings: {
      type: printSettingsSchema,
      required: true,
    },
  },
  { _id: false },
);

const orderSchema = new Schema<IOrder>(
  {
    customer: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    shop: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
    },
    files: {
      type: [orderFileSchema],
      required: true,
    },
    status: {
      type: String,
      enum: ["Pending", "Accepted", "Printing", "Completed", "Rejected"],
      default: "Pending",
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
    },
    deliveryType: {
      type: String,
      enum: ["pickup", "delivery"],
      default: "pickup",
    },
    notes: String,
    otp: Number,
  },
  {
    timestamps: true,
  },
);

orderSchema.index({ shop: 1, customer: 1 });

const Order = model<IOrder>("Order", orderSchema);

export default Order;
