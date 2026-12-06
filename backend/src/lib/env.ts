import dotenv from "dotenv";

// Keep local SMTP credentials in ignored .env.local; regular .env fills the remaining settings.
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `ไม่พบค่า ${name} ใน .env — คัดลอก backend/.env.example เป็น backend/.env แล้วใส่ค่าให้ครบ`
    );
  }
  return value;
}

export const env = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
  maxGameFileBytes: Number(process.env.MAX_GAME_FILE_MB ?? 200) * 1024 * 1024,
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || "",
  // ตอน dev ที่ยังไม่ได้ตั้งค่า SMTP: ให้พิมพ์รหัสยืนยันลง console แทนการส่งอีเมลจริง
  devShowVerificationCode: process.env.AUTH_DEV_SHOW_CODE === "true",
  // พร้อมเพย์: เบอร์โทร 10 หลัก / เลขบัตรประชาชน 13 หลัก / เลข e-Wallet 15 หลัก
  promptpayId: (process.env.PROMPTPAY_ID ?? "").trim(),
  promptpayName: (process.env.PROMPTPAY_NAME ?? "").trim(),
  // เข้าสู่ระบบด้วยโซเชียล (เว้นว่าง = ปิดปุ่มนั้นในหน้าเข้าสู่ระบบ)
  googleClientId: (process.env.GOOGLE_CLIENT_ID ?? "").trim(),
  facebookAppId: (process.env.FACEBOOK_APP_ID ?? "").trim(),
  frontendUrl: process.env.FRONTEND_URL ?? process.env.CORS_ORIGIN ?? "http://localhost:5173",
};
