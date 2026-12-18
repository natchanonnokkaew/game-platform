import crypto from "node:crypto";
import { env } from "./env";

/**
 * License Key รูปแบบ  HAFT-XXXXX-XXXXX-XXXXX-CCCCC
 *
 *   XXXXX x 3  ค่าสุ่ม 15 ตัวจาก crypto.randomBytes (31^15 ≈ 2.3 x 10^22 แบบ) เดาไม่ได้
 *   CCCCC      ตัวตรวจสอบ = HMAC-SHA256(LICENSE_SECRET, ค่าสุ่ม + รหัสเกม + รหัสผู้ซื้อ)
 *
 * ป้องกันการลักลอบ:
 *   - ความไม่ซ้ำ: ฐานข้อมูลบังคับ UNIQUE ที่ licenseKey และสุ่มใหม่ถ้าชนกัน
 *   - ผูกกับผู้ซื้อและเกม: นำคีย์ไปใช้กับเกมอื่นหรือบัญชีอื่น ตัวตรวจสอบจะไม่ตรง
 *   - ปลอมคีย์เองไม่ได้: ต้องรู้ LICENSE_SECRET ซึ่งอยู่บนเซิร์ฟเวอร์เท่านั้น
 *   - ผู้ดูแลระบบเพิกถอนคีย์ที่หลุดออกไปได้ (keyRevokedAt)
 */

// ตัดตัวที่สับสนง่ายออก (0/O, 1/I/L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LICENSE_PATTERN = /^HAFT-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}-[A-Z2-9]{5}$/;

function randomChars(length: number) {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function checksum(body: string, gameId: string, userId: string) {
  const digest = crypto.createHmac("sha256", env.licenseSecret).update(`${body}|${gameId}|${userId}`).digest();
  return Array.from(digest.subarray(0, 5), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function makeLicenseKey(gameId: string, userId: string) {
  const body = randomChars(15);
  return `HAFT-${body.slice(0, 5)}-${body.slice(5, 10)}-${body.slice(10, 15)}-${checksum(body, gameId, userId)}`;
}

/** ตรวจว่าคีย์นี้ถูกสร้างโดยระบบให้ผู้ซื้อคนนี้ สำหรับเกมนี้จริง */
export function keyMatches(key: string, gameId: string, userId: string) {
  if (!LICENSE_PATTERN.test(key)) return false;
  const parts = key.split("-");
  const expected = checksum(parts.slice(1, 4).join(""), gameId, userId);
  return crypto.timingSafeEqual(Buffer.from(parts[4]), Buffer.from(expected));
}

/** แสดงคีย์แบบซ่อนบางส่วน เช่น HAFT-•••••-•••••-•••••-AB3CD */
export const maskKey = (key: string) => key.replace(/^(HAFT)-.{5}-.{5}-.{5}-/, "$1-•••••-•••••-•••••-");
