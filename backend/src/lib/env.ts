import dotenv from "dotenv";

// ค่า SMTP จริงเก็บใน .env.local (ไม่ขึ้น Git) แล้วค่อยโหลด .env
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`ไม่พบค่า ${name} ใน .env — คัดลอก backend/.env.example เป็น backend/.env แล้วใส่ค่าให้ครบ`);
  }
  return value;
}

export const env = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  // ใช้เซ็นตัวตรวจสอบท้าย License Key — ถ้าไม่ตั้ง จะใช้ JWT_SECRET แทน
  licenseSecret: process.env.LICENSE_SECRET || required("JWT_SECRET"),
  port: Number(process.env.PORT ?? 5000),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
  // ระบบทดลอง: ใช้ไฟล์เกมขนาดเล็กเพื่อทดสอบว่าอัปโหลด/ดาวน์โหลดได้
  maxGameFileMB: Number(process.env.MAX_GAME_FILE_MB ?? 50),
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  smtpFrom: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || "",
  // ตอนพัฒนาที่ยังไม่ได้ตั้งค่า SMTP: พิมพ์รหัส 6 หลักลง console ของ backend แทนการส่งอีเมล
  devShowCode: process.env.AUTH_DEV_SHOW_CODE === "true",
};
