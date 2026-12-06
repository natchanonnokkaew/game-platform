import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { maskPhone, normalizeThaiPhone } from "../lib/phone";
import { canRevealMockCode, sendPhoneOtp, smsIsMocked } from "../lib/sms";

export const phoneRouter = Router();

const CODE_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SEC = 60;

/** ขอรหัส OTP ไปที่เบอร์ที่กรอก */
phoneRouter.post("/send-code", requireAuth, async (req, res) => {
  const parsed = z.object({ phone: z.string().trim().min(9) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกเบอร์โทรศัพท์" });

  const phone = normalizeThaiPhone(parsed.data.phone);
  if (!phone) {
    return res.status(400).json({ error: "เบอร์โทรไม่ถูกต้อง ใช้รูปแบบ 0812345678 หรือ +66812345678" });
  }

  const owner = await prisma.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null } } });
  if (owner && owner.id !== req.auth!.userId) {
    return res.status(409).json({ error: "เบอร์นี้ถูกใช้ยืนยันกับบัญชีอื่นแล้ว" });
  }

  const latest = await prisma.phoneVerification.findFirst({
    where: { userId: req.auth!.userId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (latest) {
    const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
    if (elapsed < RESEND_COOLDOWN_SEC) {
      return res
        .status(429)
        .json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${Math.ceil(RESEND_COOLDOWN_SEC - elapsed)} วินาที` });
    }
  }

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await prisma.$transaction(async (tx) => {
    await tx.phoneVerification.updateMany({
      where: { userId: req.auth!.userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.phoneVerification.create({
      data: {
        userId: req.auth!.userId,
        phone,
        codeHash: await bcrypt.hash(code, 10),
        expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
      },
    });
  });

  await sendPhoneOtp(phone, code, CODE_TTL_MINUTES);

  res.json({
    phone,
    maskedPhone: maskPhone(phone),
    expiresInMinutes: CODE_TTL_MINUTES,
    mocked: smsIsMocked(),
    // โหมดจำลองเท่านั้น — ของจริงต้องไม่ส่งรหัสกลับมาทาง API เด็ดขาด
    mockCode: canRevealMockCode() ? code : undefined,
    message: smsIsMocked()
      ? `โหมดจำลอง: ยังไม่ได้ส่ง SMS จริง รหัสแสดงอยู่ด้านล่างและใน console ของเซิร์ฟเวอร์`
      : `ส่งรหัส 6 หลักไปที่ ${maskPhone(phone)} แล้ว`,
  });
});

/** ยืนยันรหัส OTP แล้วผูกเบอร์กับบัญชี */
phoneRouter.post("/verify", requireAuth, async (req, res) => {
  const parsed = z
    .object({ code: z.string().trim().regex(/^\d{6}$/, "รหัสต้องเป็นตัวเลข 6 หลัก") })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const record = await prisma.phoneVerification.findFirst({
    where: { userId: req.auth!.userId, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.expiresAt <= new Date()) {
    return res.status(400).json({ error: "รหัสหมดอายุแล้ว กรุณากดขอรหัสใหม่" });
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    return res.status(429).json({ error: "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่" });
  }
  if (!(await bcrypt.compare(parsed.data.code, record.codeHash))) {
    const updated = await prisma.phoneVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const left = MAX_ATTEMPTS - updated.attempts;
    return res.status(400).json({
      error: left > 0 ? `รหัสไม่ถูกต้อง เหลือโอกาสอีก ${left} ครั้ง` : "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่",
    });
  }

  const taken = await prisma.user.findFirst({
    where: { phone: record.phone, phoneVerifiedAt: { not: null }, NOT: { id: req.auth!.userId } },
  });
  if (taken) return res.status(409).json({ error: "เบอร์นี้ถูกใช้ยืนยันกับบัญชีอื่นไปแล้ว" });

  await prisma.$transaction(async (tx) => {
    await tx.phoneVerification.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.user.update({
      where: { id: req.auth!.userId },
      data: { phone: record.phone, phoneVerifiedAt: new Date() },
    });
  });

  res.json({
    phone: record.phone,
    maskedPhone: maskPhone(record.phone),
    message: "ยืนยันเบอร์โทรศัพท์เรียบร้อยแล้ว",
  });
});

/** ยกเลิกการผูกเบอร์ */
phoneRouter.delete("/", requireAuth, async (req, res) => {
  await prisma.user.update({
    where: { id: req.auth!.userId },
    data: { phone: null, phoneVerifiedAt: null },
  });
  res.json({ message: "นำเบอร์โทรศัพท์ออกจากบัญชีแล้ว" });
});
