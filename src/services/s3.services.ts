import { PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

import s3 from "../config/s3.js";

const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME!;

export const uploadFileToS3 = async (file: Express.Multer.File, key: string) => {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
  });

  await s3.send(command);

  return key;
};

export const deleteFileFromS3 = async (key: string) => {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });

  await s3.send(command);

  return key;
};
