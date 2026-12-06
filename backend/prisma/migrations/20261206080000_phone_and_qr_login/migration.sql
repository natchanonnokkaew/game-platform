-- ยืนยันเบอร์โทรด้วย OTP (โหมดจำลอง) และเข้าสู่ระบบด้วย QR

CREATE TYPE "QrLoginStatus" AS ENUM ('PENDING', 'APPROVED', 'CONSUMED', 'REJECTED');

ALTER TABLE "User" ADD COLUMN "phone" TEXT;
ALTER TABLE "User" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

CREATE TABLE "PhoneVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneVerification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PhoneVerification_userId_idx" ON "PhoneVerification"("userId");
CREATE INDEX "PhoneVerification_expiresAt_idx" ON "PhoneVerification"("expiresAt");

ALTER TABLE "PhoneVerification"
ADD CONSTRAINT "PhoneVerification_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "QrLoginSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "pollHash" TEXT NOT NULL,
    "status" "QrLoginStatus" NOT NULL DEFAULT 'PENDING',
    "userId" TEXT,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "approvedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrLoginSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QrLoginSession_tokenHash_key" ON "QrLoginSession"("tokenHash");
CREATE UNIQUE INDEX "QrLoginSession_pollHash_key" ON "QrLoginSession"("pollHash");
CREATE INDEX "QrLoginSession_expiresAt_idx" ON "QrLoginSession"("expiresAt");

ALTER TABLE "QrLoginSession"
ADD CONSTRAINT "QrLoginSession_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
