-- คลิปแนะนำเกม (ลิงก์ภายนอก หรือไฟล์ที่อัปโหลด)
-- ใช้ IF NOT EXISTS เพื่อให้รันซ้ำได้ปลอดภัย กรณีรอบก่อนค้างกลางทาง
ALTER TABLE "Game" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;
