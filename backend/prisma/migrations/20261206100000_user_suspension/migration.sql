-- ผู้ดูแลระบบระงับบัญชีผู้ใช้
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3);
