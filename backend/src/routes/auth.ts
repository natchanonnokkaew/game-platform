import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, signToken } from "../middleware/auth";
import { sendCode } from "../lib/email";
import { clientIp, withinLimit } from "../lib/http";

export const authRouter = Router();

/**
 * การยืนยันตัวตน
 *   สมัคร → ระบบส่งรหัส 6 หลักทางอีเมล → ยืนยันรหัส → เข้าสู่ระบบได้
 *   ลืมรหัสผ่าน → ขอรหัส 6 หลัก → กรอกรหัส + รหัสผ่านใหม่
 */

type Purpose = "VERIFY_EMAIL" | "RESET_PASSWORD";

const CODE_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const WINDOW_MS = 15 * 60 * 1000;

const codeSchema = z.string().trim().regex(/^\d{6}$/, "รหัสต้องเป็นตัวเลข 6 หลัก");
const passwordSchema = z.string().min(8, "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร");

const publicUser = (u: { id: string; email: string; displayName: string; role: "PLAYER" | "DEVELOPER" | "ADMIN" }) => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  role: u.role,
});

const findByEmail = (email: string) => prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

/** ออกรหัสใหม่ (ยกเลิกรหัสเก่าที่ยังไม่ได้ใช้) แล้วส่งทางอีเมล */
async function issueAndSend(userId: string, email: string, purpose: Purpose) {
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const record = await prisma.$transaction(async (tx) => {
    await tx.authCode.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
    return tx.authCode.create({
      data: {
        userId,
        purpose,
        codeHash: await bcrypt.hash(code, 10),
        expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
      },
    });
  });
  try {
    await sendCode(email, purpose, code, CODE_MINUTES);
  } catch (error) {
    await prisma.authCode.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    throw error;
  }
}

/** เพิ่งส่งรหัสไปไม่ถึง 60 วินาที → คืนจำนวนวินาทีที่ต้องรอ */
async function secondsToWait(userId: string, purpose: Purpose) {
  const latest = await prisma.authCode.findFirst({ where: { userId, purpose }, orderBy: { createdAt: "desc" } });
  if (!latest) return 0;
  const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
  return elapsed < RESEND_SECONDS ? Math.ceil(RESEND_SECONDS - elapsed) : 0;
}

/** ตรวจรหัสที่ผู้ใช้กรอก ถูกต้องแล้วตัดทิ้ง (ใช้ได้ครั้งเดียว) */
async function useCode(userId: string, purpose: Purpose, code: string): Promise<string | null> {
  const record = await prisma.authCode.findFirst({
    where: { userId, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.expiresAt <= new Date()) return "รหัสหมดอายุแล้ว กรุณากดขอรหัสใหม่";
  if (record.attempts >= MAX_ATTEMPTS) return "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่";
  if (!(await bcrypt.compare(code, record.codeHash))) {
    const { attempts } = await prisma.authCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    const left = MAX_ATTEMPTS - attempts;
    return left > 0 ? `รหัสไม่ถูกต้อง เหลือโอกาสอีก ${left} ครั้ง` : "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่";
  }
  const claimed = await prisma.authCode.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return claimed.count === 1 ? null : "รหัสนี้ถูกใช้ไปแล้ว กรุณากดขอรหัสใหม่";
}

/* ---------------- สมัครสมาชิก ---------------- */

const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("รูปแบบอีเมลไม่ถูกต้อง"),
    password: passwordSchema,
    displayName: z.string().trim().min(2, "ชื่อที่แสดงต้องยาวอย่างน้อย 2 ตัวอักษร").max(60),
    role: z.enum(["PLAYER", "DEVELOPER"]).default("PLAYER"),
    studioName: z.string().trim().max(80).optional(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "กรุณายอมรับข้อกำหนดการใช้งาน" }) }),
  })
  .refine((d) => d.role !== "DEVELOPER" || (d.studioName?.length ?? 0) >= 2, {
    message: "กรุณากรอกชื่อสตูดิโอ",
  });

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!withinLimit(`register:${clientIp(req)}`, 10, WINDOW_MS)) {
    return res.status(429).json({ error: "สมัครบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }

  const { email, password, displayName, role, studioName } = parsed.data;
  const data = {
    passwordHash: await bcrypt.hash(password, 12),
    displayName,
    role,
    studioName: role === "DEVELOPER" ? studioName : null,
    // สมัครเป็นผู้พัฒนา = รอผู้ดูแลระบบอนุมัติก่อนอัปโหลดเกมได้
    devStatus: role === "DEVELOPER" ? ("PENDING" as const) : null,
  };

  const existing = await findByEmail(email);
  if (existing?.emailVerifiedAt) return res.status(409).json({ error: "อีเมลนี้ถูกใช้แล้ว" });

  let userId: string;
  if (existing) {
    // สมัครค้างไว้แต่ยังไม่ยืนยัน — ใช้ข้อมูลการสมัครล่าสุดแทน
    const wait = await secondsToWait(existing.id, "VERIFY_EMAIL");
    if (wait > 0) return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาที` });
    await prisma.user.update({ where: { id: existing.id }, data });
    userId = existing.id;
  } else {
    userId = (await prisma.user.create({ data: { email, ...data } })).id;
  }

  try {
    await issueAndSend(userId, email, "VERIFY_EMAIL");
  } catch {
    if (!existing) await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    return res.status(503).json({ error: "ส่งอีเมลยืนยันไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า SMTP หรือลองใหม่" });
  }

  res.status(201).json({ pendingVerification: true, email, message: `ส่งรหัสยืนยัน 6 หลักไปที่ ${email} แล้ว` });
});

/** ยืนยันอีเมล — ถูกต้องแล้วเข้าสู่ระบบให้ทันที */
authRouter.post("/verify-email", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email(), code: codeSchema }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!withinLimit(`verify:${clientIp(req)}`, 20, WINDOW_MS)) {
    return res.status(429).json({ error: "ลองบ่อยเกินไป กรุณารอสักครู่" });
  }

  const user = await findByEmail(parsed.data.email);
  if (!user) return res.status(400).json({ error: "ไม่พบบัญชีของอีเมลนี้ กรุณาสมัครใหม่" });
  if (user.emailVerifiedAt) return res.status(400).json({ error: "อีเมลนี้ยืนยันแล้ว กรุณาเข้าสู่ระบบ" });

  const error = await useCode(user.id, "VERIFY_EMAIL", parsed.data.code);
  if (error) return res.status(400).json({ error });

  const verified = await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  res.json({ token: signToken({ userId: verified.id, role: verified.role }), user: publicUser(verified) });
});

/** ขอรหัสยืนยันอีเมลใหม่ */
authRouter.post("/resend-code", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกอีเมลให้ถูกต้อง" });
  if (!withinLimit(`resend:${clientIp(req)}`, 5, WINDOW_MS)) {
    return res.status(429).json({ error: "ขอรหัสบ่อยเกินไป กรุณารอสักครู่" });
  }
  const user = await findByEmail(parsed.data.email);
  const message = "ถ้าอีเมลนี้รอการยืนยันอยู่ ระบบจะส่งรหัสใหม่ให้";
  if (!user || user.emailVerifiedAt) return res.json({ message });

  const wait = await secondsToWait(user.id, "VERIFY_EMAIL");
  if (wait > 0) return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาที` });
  try {
    await issueAndSend(user.id, user.email, "VERIFY_EMAIL");
  } catch {
    return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
  }
  res.json({ message });
});

/* ---------------- เข้าสู่ระบบ ---------------- */

authRouter.post("/login", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().min(1), password: z.string().min(1) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรอกอีเมลและรหัสผ่าน" });
  if (!withinLimit(`login:${clientIp(req)}`, 30, WINDOW_MS)) {
    return res.status(429).json({ error: "เข้าสู่ระบบผิดบ่อยเกินไป กรุณารอสักครู่" });
  }

  const user = await findByEmail(parsed.data.email);
  // ข้อความเดียวกันทั้งกรณีไม่มีอีเมลและรหัสผิด เพื่อไม่บอกใบ้ว่ามีบัญชีนี้หรือไม่
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  }
  if (user.suspendedAt) return res.status(403).json({ error: "บัญชีนี้ถูกระงับโดยผู้ดูแลระบบ" });
  if (!user.emailVerifiedAt) {
    return res.status(403).json({
      error: "ยังไม่ได้ยืนยันอีเมล กรุณากรอกรหัสที่ส่งไปทางอีเมลก่อน",
      code: "EMAIL_NOT_VERIFIED",
      email: user.email,
    });
  }
  res.json({ token: signToken({ userId: user.id, role: user.role }), user: publicUser(user) });
});

/* ---------------- ลืมรหัสผ่าน (รหัส 6 หลักทางอีเมล) ---------------- */

authRouter.post("/forgot-password", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกอีเมลให้ถูกต้อง" });
  if (!withinLimit(`forgot:${clientIp(req)}`, 5, WINDOW_MS)) {
    return res.status(429).json({ error: "ขอบ่อยเกินไป กรุณารอสักครู่" });
  }
  const message = "ถ้าอีเมลนี้มีบัญชีอยู่ ระบบจะส่งรหัสตั้งรหัสผ่านใหม่ให้ กรุณาตรวจสอบกล่องจดหมาย";
  const user = await findByEmail(parsed.data.email);
  if (!user) return res.json({ message });

  const wait = await secondsToWait(user.id, "RESET_PASSWORD");
  if (wait > 0) return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาที` });
  try {
    await issueAndSend(user.id, user.email, "RESET_PASSWORD");
  } catch {
    return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
  }
  res.json({ message });
});

authRouter.post("/reset-password", async (req, res) => {
  const parsed = z
    .object({ email: z.string().trim().email(), code: codeSchema, password: passwordSchema })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!withinLimit(`reset:${clientIp(req)}`, 20, WINDOW_MS)) {
    return res.status(429).json({ error: "ลองบ่อยเกินไป กรุณารอสักครู่" });
  }

  const user = await findByEmail(parsed.data.email);
  if (!user) return res.status(400).json({ error: "รหัสไม่ถูกต้องหรือหมดอายุ" });
  const error = await useCode(user.id, "RESET_PASSWORD", parsed.data.code);
  if (error) return res.status(400).json({ error });

  await prisma.user.update({
    where: { id: user.id },
    // กรอกรหัสจากอีเมลได้ = เป็นเจ้าของอีเมลจริง จึงถือว่ายืนยันอีเมลแล้วด้วย
    data: { passwordHash: await bcrypt.hash(parsed.data.password, 12), emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
  });
  res.json({ message: "ตั้งรหัสผ่านใหม่เรียบร้อย กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" });
});

/* ---------------- ข้อมูลผู้ใช้ปัจจุบัน ---------------- */

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: { id: true, email: true, displayName: true, role: true, studioName: true, devStatus: true, createdAt: true },
  });
  if (!user) return res.status(404).json({ error: "ไม่พบผู้ใช้" });
  res.json(user);
});
