import { env } from "./env";

/**
 * ส่ง SMS — ตอนนี้เป็น "โหมดจำลอง" ยังไม่ได้ต่อผู้ให้บริการจริง
 *
 * รหัส OTP จะถูกพิมพ์ลง console ของเซิร์ฟเวอร์ และส่งกลับไปแสดงบนหน้าเว็บ
 * เฉพาะตอน AUTH_DEV_SHOW_CODE=true เพื่อให้สาธิตได้โดยไม่มีค่าใช้จ่าย
 *
 * ถ้าจะต่อของจริง (เช่น Twilio / ThaiBulkSMS) ให้แก้เฉพาะฟังก์ชันนี้
 * แล้วเปลี่ยน smsIsMocked() ให้คืนค่า false — ส่วนอื่นของระบบไม่ต้องแก้
 */
export function smsIsMocked() {
  return true;
}

export async function sendPhoneOtp(phone: string, code: string, minutes: number) {
  console.log(`\n[SMS จำลอง] รหัสยืนยันเบอร์ ${phone} คือ ${code} — มีอายุ ${minutes} นาที\n`);
}

/** ให้ส่งรหัสกลับไปแสดงบนหน้าเว็บได้ไหม (เฉพาะโหมดจำลองตอนพัฒนา) */
export function canRevealMockCode() {
  return smsIsMocked() && env.devShowVerificationCode;
}
