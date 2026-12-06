import { Router } from "express";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, signToken } from "../middleware/auth";
import { env } from "../lib/env";
import {
  isEmailConfigured,
  sendEmailChangeCodeEmail,
  sendEmailChangedNotice,
  sendPasswordResetEmail,
  sendSignupCodeEmail,
} from "../lib/email";
import { assertUsableEmail, EmailNotUsableError } from "../lib/emailCheck";
import { maskPhone, normalizeThaiPhone } from "../lib/phone";
import { canRevealMockCode, sendPhoneOtp, smsIsMocked } from "../lib/sms";
import { facebookEnabled, googleEnabled, SocialAuthError, verifySocialToken } from "../lib/social";

export const authRouter = Router();

/* ---------------- ค่าคงที่ของระบบยืนยันตัวตน ---------------- */

const CODE_TTL_MINUTES = 15;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_SEC = 60;
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_REQUESTS = 5;

const genericResetMessage =
  "ถ้าอีเมลนี้ผูกกับบัญชี ระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้ กรุณาตรวจสอบกล่องจดหมายและโฟลเดอร์ Spam";
const genericResendMessage =
  "ถ้าอีเมลนี้รอการยืนยันอยู่ ระบบจะส่งรหัสใหม่ให้ กรุณาตรวจสอบกล่องจดหมายและโฟลเดอร์ Spam";

/* ---------------- จำกัดจำนวนครั้งต่อ IP (เก็บในหน่วยความจำ) ---------------- */

const buckets = new Map<string, { count: number; windowStartedAt: number }>();

function withinLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.windowStartedAt >= windowMs) {
    buckets.set(key, { count: 1, windowStartedAt: now });
    return true;
  }
  if (current.count >= max) return false;
  current.count += 1;
  return true;
}

const clientIp = (req: { ip?: string; socket: { remoteAddress?: string } }) =>
  req.ip || req.socket.remoteAddress || "unknown";

/* ---------------- รหัสยืนยัน 6 หลัก ---------------- */

type Purpose = "SIGNUP" | "EMAIL_CHANGE";

/** ออกรหัสใหม่ และยกเลิกรหัสเก่าที่ยังไม่ได้ใช้ของงานเดียวกัน */
async function issueCode(userId: string, email: string, purpose: Purpose) {
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000);

  await prisma.$transaction(async (tx) => {
    await tx.emailVerification.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.emailVerification.create({ data: { userId, email, purpose, codeHash, expiresAt } });
  });

  return code;
}

/** ส่งรหัสออกไปจริง หรือพิมพ์ลง console ตอน dev ที่ยังไม่ได้ตั้งค่า SMTP */
async function deliverCode(kind: Purpose, email: string, code: string) {
  if (!isEmailConfigured()) {
    if (!env.devShowVerificationCode) {
      throw new Error("SMTP_NOT_CONFIGURED");
    }
    console.log(`\n[DEV] รหัสยืนยัน (${kind}) สำหรับ ${email} คือ ${code} — มีอายุ ${CODE_TTL_MINUTES} นาที\n`);
    return;
  }
  if (kind === "SIGNUP") await sendSignupCodeEmail(email, code, CODE_TTL_MINUTES);
  else await sendEmailChangeCodeEmail(email, code, CODE_TTL_MINUTES);
}

/** เพิ่งส่งรหัสไปไม่ถึง 60 วินาที ให้รอก่อน */
async function tooSoonToResend(userId: string, purpose: Purpose) {
  const latest = await prisma.emailVerification.findFirst({
    where: { userId, purpose },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!latest) return 0;
  const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
  return elapsed < RESEND_COOLDOWN_SEC ? Math.ceil(RESEND_COOLDOWN_SEC - elapsed) : 0;
}

type ConsumeResult =
  | { ok: true; email: string }
  | { ok: false; status: number; error: string };

/** ตรวจรหัสที่ผู้ใช้กรอก และตัดรหัสทิ้งเมื่อถูกต้อง */
async function consumeCode(userId: string, purpose: Purpose, code: string): Promise<ConsumeResult> {
  const record = await prisma.emailVerification.findFirst({
    where: { userId, purpose, usedAt: null },
    orderBy: { createdAt: "desc" },
  });

  if (!record || record.expiresAt <= new Date()) {
    return { ok: false, status: 400, error: "รหัสหมดอายุแล้ว กรุณากดขอรหัสใหม่" };
  }
  if (record.attempts >= MAX_CODE_ATTEMPTS) {
    return { ok: false, status: 429, error: "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่" };
  }
  if (!(await bcrypt.compare(code, record.codeHash))) {
    const updated = await prisma.emailVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const left = MAX_CODE_ATTEMPTS - updated.attempts;
    return {
      ok: false,
      status: 400,
      error: left > 0 ? `รหัสไม่ถูกต้อง เหลือโอกาสอีก ${left} ครั้ง` : "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่",
    };
  }

  const claimed = await prisma.emailVerification.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) {
    return { ok: false, status: 400, error: "รหัสนี้ถูกใช้ไปแล้ว กรุณากดขอรหัสใหม่" };
  }
  return { ok: true, email: record.email };
}

const publicUser = (user: { id: string; email: string; displayName: string; role: "PLAYER" | "DEVELOPER" | "ADMIN" }) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: user.role,
});

/** ค้นผู้ใช้จากอีเมลโดยไม่สนตัวพิมพ์ใหญ่เล็ก */
const findUserByEmail = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });

/* ---------------- สมัครสมาชิก ---------------- */

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร"),
  displayName: z.string().min(2),
  role: z.enum(["PLAYER", "DEVELOPER"]).default("PLAYER"),
  studioName: z.string().min(2).optional(),
  // เบอร์โทร (ไม่บังคับ) — เก็บไว้ก่อน ค่อยยืนยันด้วย OTP ในหน้าตั้งค่าบัญชี
  phone: z.string().trim().optional(),
});

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  if (!withinLimit(`register:${clientIp(req)}`, 10, RESET_WINDOW_MS)) {
    return res.status(429).json({ error: "สมัครสมาชิกบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }
  if (!isEmailConfigured() && !env.devShowVerificationCode) {
    return res.status(503).json({ error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า จึงยืนยันอีเมลไม่ได้ กรุณาติดต่อผู้ดูแลระบบ" });
  }

  const { password, displayName, role, studioName } = parsed.data;

  let phone: string | null = null;
  if (parsed.data.phone) {
    phone = normalizeThaiPhone(parsed.data.phone);
    if (!phone) {
      return res.status(400).json({ error: "เบอร์โทรไม่ถูกต้อง ใช้รูปแบบ 0812345678 หรือเว้นว่างไว้ก็ได้" });
    }
    if (await prisma.user.findFirst({ where: { phone } })) {
      return res.status(409).json({ error: "เบอร์โทรนี้ถูกใช้กับบัญชีอื่นแล้ว" });
    }
  }

  // ต้องเป็นอีเมลที่ใช้ได้จริง ไม่ใช่อีเมลชั่วคราวหรือโดเมนที่ไม่มีอยู่
  let email: string;
  try {
    email = await assertUsableEmail(parsed.data.email);
  } catch (error) {
    if (error instanceof EmailNotUsableError) return res.status(400).json({ error: error.message });
    throw error;
  }

  const existing = await findUserByEmail(email);
  if (existing?.emailVerifiedAt) {
    return res.status(409).json({ error: "อีเมลนี้ถูกใช้แล้ว" });
  }
  if (existing) {
    // สมัครค้างไว้แล้วยังไม่ยืนยัน — ส่งรหัสใหม่ให้ แทนการสร้างบัญชีซ้ำ
    const wait = await tooSoonToResend(existing.id, "SIGNUP");
    if (wait > 0) {
      return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาทีก่อนขอใหม่` });
    }
    // บัญชียังไม่ได้ยืนยัน = ยังไม่มีใครพิสูจน์ว่าเป็นเจ้าของอีเมลนี้
    // จึงทับข้อมูลด้วยการสมัครครั้งล่าสุด กันคนอื่นมาจองอีเมลของเราไว้ก่อน
    await prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash: await bcrypt.hash(password, 12), displayName, role, phone },
    });
    const code = await issueCode(existing.id, email, "SIGNUP");
    try {
      await deliverCode("SIGNUP", email, code);
    } catch {
      return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
    }
    return res.status(200).json({
      pendingVerification: true,
      email,
      expiresInMinutes: CODE_TTL_MINUTES,
      message: "บัญชีนี้สมัครไว้แล้วแต่ยังไม่ได้ยืนยันอีเมล ระบบส่งรหัสใหม่ให้แล้ว",
    });
  }

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 12),
      displayName,
      role,
      phone,
      // สมัครเป็นผู้พัฒนา = สร้างโปรไฟล์สถานะ PENDING รอ admin อนุมัติ
      developerProfile:
        role === "DEVELOPER" ? { create: { studioName: studioName ?? displayName } } : undefined,
    },
  });

  const code = await issueCode(user.id, email, "SIGNUP");
  try {
    await deliverCode("SIGNUP", email, code);
  } catch {
    // ส่งอีเมลไม่ได้ = ยืนยันบัญชีไม่ได้ ลบบัญชีที่เพิ่งสร้างทิ้งเพื่อให้สมัครใหม่ได้
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    return res.status(503).json({ error: "ส่งอีเมลยืนยันไม่สำเร็จ กรุณาตรวจสอบอีเมลแล้วลองใหม่" });
  }

  res.status(201).json({
    pendingVerification: true,
    email,
    expiresInMinutes: CODE_TTL_MINUTES,
    message: `ส่งรหัสยืนยัน 6 หลักไปที่ ${email} แล้ว`,
  });
});

/** ยืนยันอีเมลตอนสมัคร — ถูกต้องแล้วล็อกอินให้เลย */
authRouter.post("/verify-email", async (req, res) => {
  const parsed = z
    .object({ email: z.string().trim().email(), code: z.string().trim().regex(/^\d{6}$/, "รหัสยืนยันต้องเป็นตัวเลข 6 หลัก") })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  if (!withinLimit(`verify:${clientIp(req)}`, 20, RESET_WINDOW_MS)) {
    return res.status(429).json({ error: "ลองยืนยันบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }

  const email = parsed.data.email.toLowerCase();
  const user = await findUserByEmail(email);
  if (!user) return res.status(400).json({ error: "ไม่พบบัญชีของอีเมลนี้ กรุณาสมัครใหม่" });
  if (user.emailVerifiedAt) {
    return res.status(400).json({ error: "อีเมลนี้ยืนยันแล้ว กรุณาเข้าสู่ระบบ" });
  }

  const result = await consumeCode(user.id, "SIGNUP", parsed.data.code);
  if (!result.ok) return res.status(result.status).json({ error: result.error });

  const verified = await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });

  res.json({
    token: signToken({ userId: verified.id, role: verified.role }),
    user: publicUser(verified),
    message: "ยืนยันอีเมลเรียบร้อย ยินดีต้อนรับสู่ HAFTSTAR GAME",
  });
});

/** ขอรหัสยืนยันใหม่ */
authRouter.post("/resend-code", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกอีเมลให้ถูกต้อง" });
  if (!withinLimit(`resend:${clientIp(req)}`, RESET_MAX_REQUESTS, RESET_WINDOW_MS)) {
    return res.status(429).json({ error: "ขอรหัสบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }

  const email = parsed.data.email.toLowerCase();
  const user = await findUserByEmail(email);
  if (!user || user.emailVerifiedAt) {
    // ไม่บอกว่ามีบัญชีนี้อยู่จริงหรือไม่
    return res.json({ message: genericResendMessage, expiresInMinutes: CODE_TTL_MINUTES });
  }

  const wait = await tooSoonToResend(user.id, "SIGNUP");
  if (wait > 0) {
    return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาทีก่อนขอใหม่` });
  }

  const code = await issueCode(user.id, email, "SIGNUP");
  try {
    await deliverCode("SIGNUP", email, code);
  } catch {
    return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
  }
  res.json({ message: genericResendMessage, expiresInMinutes: CODE_TTL_MINUTES });
});

/* ---------------- เข้าสู่ระบบ ---------------- */

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: "กรอกอีเมลและรหัสผ่าน" });
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: String(email).trim(), mode: "insensitive" } },
  });
  if (!user) return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  if (!user.passwordHash) {
    return res.status(400).json({
      error: "บัญชีนี้สมัครผ่าน Google หรือ Facebook กรุณาเข้าสู่ระบบด้วยช่องทางเดิม",
      code: "NO_PASSWORD",
    });
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  }
  if (user.suspendedAt) {
    return res.status(403).json({
      error: "บัญชีนี้ถูกระงับโดยผู้ดูแลระบบ กรุณาติดต่อผู้ดูแลระบบ",
      code: "ACCOUNT_SUSPENDED",
    });
  }
  if (!user.emailVerifiedAt) {
    return res.status(403).json({
      error: "ยังไม่ได้ยืนยันอีเมล กรุณากรอกรหัสยืนยันที่ส่งไปทางอีเมลก่อนเข้าสู่ระบบ",
      code: "EMAIL_NOT_VERIFIED",
      email: user.email,
    });
  }

  res.json({ token: signToken({ userId: user.id, role: user.role }), user: publicUser(user) });
});

/* ---------------- เปลี่ยนรหัสผ่าน (ขณะล็อกอินอยู่) ---------------- */

authRouter.post("/change-password", requireAuth, async (req, res) => {
  const parsed = z
    .object({
      currentPassword: z.string().min(1, "กรุณากรอกรหัสผ่านปัจจุบัน"),
      newPassword: z.string().min(8, "รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร"),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
  if (!user) return res.status(404).json({ error: "ไม่พบผู้ใช้" });

  if (!user.passwordHash) {
    return res.status(400).json({ error: "บัญชีนี้ยังไม่มีรหัสผ่าน (สมัครผ่านโซเชียล) — ใช้เมนูลืมรหัสผ่านเพื่อตั้งรหัสใหม่" });
  }
  if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return res.status(400).json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
  }
  if (await bcrypt.compare(parsed.data.newPassword, user.passwordHash)) {
    return res.status(400).json({ error: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม" });
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    // ลิงก์รีเซ็ตรหัสผ่านที่ค้างอยู่ใช้ไม่ได้อีก
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
  });

  res.json({ message: "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
});

/* ---------------- เปลี่ยนอีเมล (ต้องยืนยันอีเมลใหม่ด้วยรหัส) ---------------- */

authRouter.post("/change-email", requireAuth, async (req, res) => {
  const parsed = z
    .object({
      newEmail: z.string().trim().email("รูปแบบอีเมลไม่ถูกต้อง"),
      password: z.string().min(1, "กรุณากรอกรหัสผ่านเพื่อยืนยันตัวตน"),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (!isEmailConfigured() && !env.devShowVerificationCode) {
    return res.status(503).json({ error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า จึงเปลี่ยนอีเมลไม่ได้" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
  if (!user) return res.status(404).json({ error: "ไม่พบผู้ใช้" });
  if (!user.passwordHash || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(400).json({ error: "รหัสผ่านไม่ถูกต้อง" });
  }

  let newEmail: string;
  try {
    newEmail = await assertUsableEmail(parsed.data.newEmail);
  } catch (error) {
    if (error instanceof EmailNotUsableError) return res.status(400).json({ error: error.message });
    throw error;
  }

  if (newEmail === user.email.toLowerCase()) {
    return res.status(400).json({ error: "อีเมลใหม่ต้องไม่ซ้ำกับอีเมลเดิม" });
  }
  if (await findUserByEmail(newEmail)) {
    return res.status(409).json({ error: "อีเมลนี้ถูกใช้กับบัญชีอื่นแล้ว" });
  }

  const wait = await tooSoonToResend(user.id, "EMAIL_CHANGE");
  if (wait > 0) {
    return res.status(429).json({ error: `เพิ่งส่งรหัสไปแล้ว กรุณารออีก ${wait} วินาทีก่อนขอใหม่` });
  }

  const code = await issueCode(user.id, newEmail, "EMAIL_CHANGE");
  try {
    await deliverCode("EMAIL_CHANGE", newEmail, code);
  } catch {
    return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
  }

  res.json({
    pendingVerification: true,
    email: newEmail,
    expiresInMinutes: CODE_TTL_MINUTES,
    message: `ส่งรหัสยืนยัน 6 หลักไปที่ ${newEmail} แล้ว อีเมลจะเปลี่ยนหลังยืนยันรหัสเท่านั้น`,
  });
});

authRouter.post("/change-email/verify", requireAuth, async (req, res) => {
  const parsed = z
    .object({ code: z.string().trim().regex(/^\d{6}$/, "รหัสยืนยันต้องเป็นตัวเลข 6 หลัก") })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
  if (!user) return res.status(404).json({ error: "ไม่พบผู้ใช้" });

  const result = await consumeCode(user.id, "EMAIL_CHANGE", parsed.data.code);
  if (!result.ok) return res.status(result.status).json({ error: result.error });

  // กันกรณีมีคนอื่นสมัครด้วยอีเมลนี้ระหว่างที่รอยืนยัน
  const taken = await findUserByEmail(result.email);
  if (taken && taken.id !== user.id) {
    return res.status(409).json({ error: "อีเมลนี้ถูกใช้กับบัญชีอื่นไปแล้ว กรุณาใช้อีเมลอื่น" });
  }

  const previousEmail = user.email;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { email: result.email, emailVerifiedAt: new Date() },
  });

  // แจ้งอีเมลเดิมให้รู้ตัว — ส่งไม่สำเร็จก็ไม่ถือว่าเปลี่ยนอีเมลล้มเหลว
  if (isEmailConfigured()) {
    sendEmailChangedNotice(previousEmail, updated.email).catch((error) =>
      console.error("แจ้งเตือนอีเมลเดิมไม่สำเร็จ", error instanceof Error ? error.message : error)
    );
  }

  res.json({
    token: signToken({ userId: updated.id, role: updated.role }),
    user: publicUser(updated),
    message: "เปลี่ยนอีเมลเรียบร้อยแล้ว ครั้งต่อไปให้เข้าสู่ระบบด้วยอีเมลใหม่",
  });
});

/* ---------------- เข้าสู่ระบบด้วย Google / Facebook ---------------- */

/** บอกหน้าเว็บว่าช่องทางไหนเปิดใช้งานอยู่ */
authRouter.get("/providers", (_req, res) => {
  res.json({
    google: googleEnabled() ? { enabled: true, clientId: env.googleClientId } : { enabled: false },
    facebook: facebookEnabled() ? { enabled: true, appId: env.facebookAppId } : { enabled: false },
    phone: { enabled: true, mocked: smsIsMocked() },
  });
});

/**
 * POST /api/auth/social  { provider, token }
 * มีบัญชีอยู่แล้ว = เข้าสู่ระบบเลย · ยังไม่มี = สร้างบัญชีให้อัตโนมัติ
 */
authRouter.post("/social", async (req, res) => {
  const parsed = z
    .object({ provider: z.enum(["GOOGLE", "FACEBOOK"]), token: z.string().min(10) })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "ข้อมูลเข้าสู่ระบบไม่ครบ" });

  let identity;
  try {
    identity = await verifySocialToken(parsed.data.provider, parsed.data.token);
  } catch (error) {
    if (error instanceof SocialAuthError) return res.status(400).json({ error: error.message });
    throw error;
  }

  // 1) เคยผูกบัญชีโซเชียลนี้ไว้แล้ว → เข้าได้เลย
  const linked = await prisma.socialAccount.findUnique({
    where: { provider_providerId: { provider: identity.provider, providerId: identity.providerId } },
    include: { user: true },
  });

  let user = linked?.user ?? null;

  // 2) ยังไม่เคยผูก แต่มีบัญชีอีเมลเดียวกันอยู่แล้ว → ผูกเข้ากับบัญชีเดิม
  if (!user && identity.email) {
    user = await findUserByEmail(identity.email);
  }

  // 3) ไม่มีเลย → สร้างบัญชีใหม่ (อีเมลถือว่ายืนยันแล้วเพราะผู้ให้บริการยืนยันให้)
  if (!user) {
    if (!identity.email) {
      return res.status(400).json({
        error: "บัญชีโซเชียลนี้ไม่ได้ให้อีเมลมา จึงสมัครอัตโนมัติไม่ได้ กรุณาสมัครด้วยอีเมลแทน",
      });
    }
    user = await prisma.user.create({
      data: {
        email: identity.email,
        displayName: identity.displayName,
        emailVerifiedAt: identity.emailVerified ? new Date() : null,
      },
    });
  }

  if (user.suspendedAt) {
    return res.status(403).json({ error: "บัญชีนี้ถูกระงับโดยผู้ดูแลระบบ", code: "ACCOUNT_SUSPENDED" });
  }

  if (!linked) {
    await prisma.socialAccount.create({
      data: {
        userId: user.id,
        provider: identity.provider,
        providerId: identity.providerId,
        email: identity.email,
      },
    });
  }

  if (!user.emailVerifiedAt && identity.emailVerified) {
    user = await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  }

  res.json({ token: signToken({ userId: user.id, role: user.role }), user: publicUser(user) });
});

/* ---------------- เข้าสู่ระบบด้วยเบอร์โทรศัพท์ ---------------- */

/** ขอรหัส OTP เพื่อเข้าสู่ระบบ — ใช้ได้เฉพาะเบอร์ที่ยืนยันไว้กับบัญชีแล้ว */
authRouter.post("/phone-login/send-code", async (req, res) => {
  const parsed = z.object({ phone: z.string().trim().min(9) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกเบอร์โทรศัพท์" });
  if (!withinLimit(`phonelogin:${clientIp(req)}`, 10, RESET_WINDOW_MS)) {
    return res.status(429).json({ error: "ขอรหัสบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }

  const phone = normalizeThaiPhone(parsed.data.phone);
  if (!phone) return res.status(400).json({ error: "เบอร์โทรไม่ถูกต้อง ใช้รูปแบบ 0812345678" });

  const user = await prisma.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null } } });
  if (!user) {
    return res.status(404).json({
      error: "ไม่พบบัญชีที่ยืนยันเบอร์นี้ไว้ — เข้าสู่ระบบด้วยอีเมลก่อน แล้วไปยืนยันเบอร์ที่หน้าตั้งค่า",
    });
  }
  if (user.suspendedAt) return res.status(403).json({ error: "บัญชีนี้ถูกระงับโดยผู้ดูแลระบบ" });

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  await prisma.$transaction(async (tx) => {
    await tx.phoneVerification.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.phoneVerification.create({
      data: {
        userId: user.id,
        phone,
        codeHash: await bcrypt.hash(code, 10),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });
  });
  await sendPhoneOtp(phone, code, 10);

  res.json({
    maskedPhone: maskPhone(phone),
    mocked: smsIsMocked(),
    mockCode: canRevealMockCode() ? code : undefined,
    message: smsIsMocked()
      ? "โหมดจำลอง: รหัสแสดงอยู่ด้านล่างและใน console ของเซิร์ฟเวอร์"
      : `ส่งรหัส 6 หลักไปที่ ${maskPhone(phone)} แล้ว`,
  });
});

/** ยืนยันรหัสแล้วเข้าสู่ระบบ */
authRouter.post("/phone-login/verify", async (req, res) => {
  const parsed = z
    .object({ phone: z.string().trim().min(9), code: z.string().trim().regex(/^\d{6}$/, "รหัสต้องเป็นตัวเลข 6 หลัก") })
    .safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

  const phone = normalizeThaiPhone(parsed.data.phone);
  if (!phone) return res.status(400).json({ error: "เบอร์โทรไม่ถูกต้อง" });

  const user = await prisma.user.findFirst({ where: { phone, phoneVerifiedAt: { not: null } } });
  if (!user) return res.status(404).json({ error: "ไม่พบบัญชีที่ยืนยันเบอร์นี้ไว้" });

  const record = await prisma.phoneVerification.findFirst({
    where: { userId: user.id, phone, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!record || record.expiresAt <= new Date()) {
    return res.status(400).json({ error: "รหัสหมดอายุแล้ว กรุณากดขอรหัสใหม่" });
  }
  if (record.attempts >= MAX_CODE_ATTEMPTS) {
    return res.status(429).json({ error: "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่" });
  }
  if (!(await bcrypt.compare(parsed.data.code, record.codeHash))) {
    const updated = await prisma.phoneVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const left = MAX_CODE_ATTEMPTS - updated.attempts;
    return res.status(400).json({
      error: left > 0 ? `รหัสไม่ถูกต้อง เหลือโอกาสอีก ${left} ครั้ง` : "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณากดขอรหัสใหม่",
    });
  }

  await prisma.phoneVerification.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
  res.json({ token: signToken({ userId: user.id, role: user.role }), user: publicUser(user) });
});

/* ---------------- ลืมรหัสผ่าน ---------------- */

authRouter.post("/forgot-password", async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "กรุณากรอกอีเมลให้ถูกต้อง" });

  if (!withinLimit(`forgot:${clientIp(req)}`, RESET_MAX_REQUESTS, RESET_WINDOW_MS)) {
    return res.status(429).json({ error: "ขอรีเซ็ตรหัสผ่านบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ error: "ระบบส่งอีเมลยังไม่ได้ตั้งค่า กรุณาติดต่อผู้ดูแลระบบ" });
  }

  const email = parsed.data.email.trim();
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true },
  });
  if (!user) return res.json({ message: genericResetMessage });

  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const resetRecord = await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });
  });

  const resetUrl = new URL("/reset-password", env.frontendUrl);
  resetUrl.searchParams.set("token", token);
  try {
    await sendPasswordResetEmail(user.email, resetUrl.toString());
  } catch (error) {
    await prisma.passwordResetToken.update({
      where: { id: resetRecord.id },
      data: { usedAt: new Date() },
    });
    console.error("Password reset email delivery failed", error instanceof Error ? error.message : "unknown error");
    return res.status(503).json({ error: "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง" });
  }

  return res.json({ message: genericResetMessage });
});

authRouter.post("/reset-password", async (req, res) => {
  const parsed = z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/i),
    password: z.string().min(8, "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร"),
  }).safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "ลิงก์รีเซ็ตไม่ถูกต้อง" });
  }

  const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");
  const resetRecord = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
  const now = new Date();
  if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= now) {
    return res.status(400).json({ error: "ลิงก์นี้ไม่ถูกต้อง หมดอายุ หรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่" });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: resetRecord.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new Error("RESET_TOKEN_INVALID");

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: resetRecord.userId, usedAt: null },
        data: { usedAt: now },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "RESET_TOKEN_INVALID") {
      return res.status(400).json({ error: "ลิงก์นี้ไม่ถูกต้อง หมดอายุ หรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่" });
    }
    throw error;
  }

  return res.json({ message: "ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" });
});

/* ---------------- ข้อมูลผู้ใช้ปัจจุบัน ---------------- */

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      avatarUrl: true,
      emailVerifiedAt: true,
      phone: true,
      phoneVerifiedAt: true,
      suspendedAt: true,
      developerProfile: { select: { id: true, studioName: true, status: true } },
    },
  });
  if (!user) return res.status(404).json({ error: "ไม่พบผู้ใช้" });
  res.json(user);
});
