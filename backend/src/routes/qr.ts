import { Router } from "express";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma";
import { env } from "../lib/env";
import { optionalAuth, requireAuth, signToken } from "../middleware/auth";
import { toQrDataUrl } from "../lib/qrImage";

export const qrRouter = Router();

const SESSION_TTL_MS = 3 * 60_000;

const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const randomSecret = () => crypto.randomBytes(32).toString("hex");

qrRouter.post("/start", async (req, res) => {
  const token = randomSecret();
  const pollSecret = randomSecret();

  await prisma.qrLoginSession.create({
    data: {
      tokenHash: hash(token),
      pollHash: hash(pollSecret),
      userAgent: req.headers["user-agent"]?.slice(0, 200) ?? null,
      ipAddress: (req.ip || req.socket.remoteAddress || "").slice(0, 60) || null,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });

  const scanUrl = new URL(`/qr/${token}`, env.frontendUrl).toString();
  res.status(201).json({
    pollSecret,
    scanUrl,
    qrDataUrl: await toQrDataUrl(scanUrl),
    expiresInSeconds: Math.floor(SESSION_TTL_MS / 1000),
  });
});

/** คอมถามสถานะเป็นระยะ — อนุมัติแล้วจะได้ token เข้าสู่ระบบ (ใช้ได้ครั้งเดียว) */
qrRouter.get("/status/:pollSecret", async (req, res) => {
  const session = await prisma.qrLoginSession.findUnique({
    where: { pollHash: hash(req.params.pollSecret) },
    include: { user: true },
  });

  if (!session) return res.status(404).json({ status: "NOT_FOUND" });
  if (session.status === "CONSUMED") return res.json({ status: "CONSUMED" });
  if (session.status === "REJECTED") return res.json({ status: "REJECTED" });
  if (session.expiresAt <= new Date()) return res.json({ status: "EXPIRED" });
  if (session.status !== "APPROVED" || !session.user) return res.json({ status: "PENDING" });

  // ตัดสิทธิ์ทันทีที่ใช้ กันการนำ pollSecret ไปขอ token ซ้ำ
  const claimed = await prisma.qrLoginSession.updateMany({
    where: { id: session.id, status: "APPROVED" },
    data: { status: "CONSUMED" },
  });
  if (claimed.count !== 1) return res.json({ status: "CONSUMED" });

  const { id, email, displayName, role } = session.user;
  res.json({
    status: "APPROVED",
    token: signToken({ userId: id, role }),
    user: { id, email, displayName, role },
  });
});

/** มือถืออ่านรายละเอียดคำขอก่อนกดอนุมัติ */
qrRouter.get("/scan/:token", optionalAuth, async (req, res) => {
  const session = await prisma.qrLoginSession.findUnique({ where: { tokenHash: hash(req.params.token) } });
  if (!session) return res.status(404).json({ error: "ไม่พบคำขอเข้าสู่ระบบนี้ กรุณาสแกน QR ใหม่" });

  const expired = session.expiresAt <= new Date();
  res.json({
    status: expired && session.status === "PENDING" ? "EXPIRED" : session.status,
    device: session.userAgent,
    ipAddress: session.ipAddress,
    requestedAt: session.createdAt,
    signedIn: Boolean(req.auth),
  });
});

qrRouter.post("/scan/:token/approve", requireAuth, async (req, res) => {
  const session = await prisma.qrLoginSession.findUnique({ where: { tokenHash: hash(req.params.token) } });
  if (!session) return res.status(404).json({ error: "ไม่พบคำขอเข้าสู่ระบบนี้" });
  if (session.status !== "PENDING") return res.status(400).json({ error: "คำขอนี้ถูกใช้หรือยกเลิกไปแล้ว" });
  if (session.expiresAt <= new Date()) return res.status(400).json({ error: "คำขอหมดอายุแล้ว กรุณาสแกน QR ใหม่" });

  const approved = await prisma.qrLoginSession.updateMany({
    where: { id: session.id, status: "PENDING" },
    data: { status: "APPROVED", userId: req.auth!.userId, approvedAt: new Date() },
  });
  if (approved.count !== 1) return res.status(400).json({ error: "คำขอนี้ถูกใช้ไปแล้ว" });

  res.json({ message: "อนุมัติแล้ว กลับไปดูที่หน้าจอคอมพิวเตอร์ได้เลย" });
});

qrRouter.post("/scan/:token/reject", requireAuth, async (req, res) => {
  await prisma.qrLoginSession.updateMany({
    where: { tokenHash: hash(req.params.token), status: "PENDING" },
    data: { status: "REJECTED" },
  });
  res.json({ message: "ยกเลิกคำขอเข้าสู่ระบบแล้ว" });
});
