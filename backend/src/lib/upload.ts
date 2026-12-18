import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { env } from "./env";

/**
 * ที่เก็บไฟล์ (เก็บในเครื่องเซิร์ฟเวอร์ — เป็นระบบทดลอง)
 *   uploads/public  รูปปกและภาพหน้าจอ เปิดดูผ่าน /uploads/... ได้
 *   uploads/private ไฟล์เกม ไม่เปิดสาธารณะ ดาวน์โหลดได้ผ่าน API ที่ตรวจสิทธิ์เท่านั้น
 */
const root = path.resolve(env.uploadDir);
export const publicDir = path.join(root, "public");
export const privateDir = path.join(root, "private");
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(privateDir, { recursive: true });

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]);

/** ชื่อไฟล์บนเซิร์ฟเวอร์เป็นค่าสุ่ม เดาไม่ได้ และไม่ใช้ชื่อเดิมของผู้ใช้ */
const storedName = (original: string) =>
  `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path.extname(original).toLowerCase().slice(0, 10)}`;

export const gameUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => cb(null, file.fieldname === "gameFile" ? privateDir : publicDir),
    filename: (_req, file, cb) => cb(null, storedName(file.originalname)),
  }),
  limits: { fileSize: env.maxGameFileMB * 1024 * 1024, files: 7 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== "gameFile" && !IMAGE_TYPES.has(file.mimetype)) {
      return cb(new Error("IMAGE_ONLY"));
    }
    cb(null, true);
  },
}).fields([
  { name: "gameFile", maxCount: 1 },
  { name: "cover", maxCount: 1 },
  { name: "screenshots", maxCount: 5 },
]);

/** path ที่เบราว์เซอร์ใช้เปิดรูป */
export const publicUrl = (filename: string) => `/uploads/${filename}`;
