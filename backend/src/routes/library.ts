import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { clientIp, withinLimit } from "../lib/http";
import { keyMatches, LICENSE_PATTERN } from "../lib/license";
import { requireAuth } from "../middleware/auth";
import { privateDir } from "../lib/upload";

export const libraryRouter = Router();

/** ส่งไฟล์เกมจากโฟลเดอร์ส่วนตัว (ไม่มี URL สาธารณะ) */
export function sendGameFile(res: import("express").Response, fileKey: string | null, fileName: string | null) {
  if (!fileKey) return res.status(404).json({ error: "ยังไม่มีไฟล์เกมในระบบ" });
  const filePath = path.join(privateDir, path.basename(fileKey));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "ไม่พบไฟล์เกมบนเซิร์ฟเวอร์" });
  res.setHeader("Cache-Control", "private, no-store");
  return res.download(filePath, fileName ?? fileKey);
}

/** GET /api/library — คลังเกมของฉัน พร้อม License Key */
libraryRouter.get("/", requireAuth, async (req, res) => {
  const items = await prisma.orderItem.findMany({
    where: { userId: req.auth!.userId },
    include: {
      order: { select: { orderNumber: true, paidAt: true } },
      game: { select: { id: true, title: true, slug: true, coverUrl: true, fileName: true, fileSize: true, developer: { select: { studioName: true } } } },
    },
    orderBy: { order: { paidAt: "desc" } },
  });
  res.json(items);
});

/**
 * GET /api/library/:gameId/download — ดาวน์โหลดได้เฉพาะเจ้าของสิทธิ์ที่คีย์ยังไม่ถูกเพิกถอน
 * จำกัด 20 ครั้งต่อชั่วโมงต่อบัญชี เพื่อกันการนำลิงก์ไปแจกจ่าย
 */
libraryRouter.get("/:gameId/download", requireAuth, async (req, res) => {
  const userId = req.auth!.userId;
  const item = await prisma.orderItem.findUnique({
    where: { userId_gameId: { userId, gameId: req.params.gameId } },
    include: { game: { select: { fileKey: true, fileName: true } } },
  });
  if (!item) return res.status(403).json({ error: "คุณยังไม่ได้ซื้อเกมนี้" });
  if (item.keyRevokedAt) return res.status(403).json({ error: "สิทธิ์ของเกมนี้ถูกเพิกถอน กรุณาติดต่อผู้ดูแลระบบ" });
  if (!withinLimit(`download:${userId}`, 20, 60 * 60 * 1000)) {
    return res.status(429).json({ error: "ดาวน์โหลดบ่อยเกินไป กรุณาลองใหม่ภายหลัง" });
  }

  await prisma.orderItem.update({
    where: { id: item.id },
    data: { downloadCount: { increment: 1 }, lastDownloadAt: new Date() },
  });
  return sendGameFile(res, item.game.fileKey, item.game.fileName);
});

/**
 * POST /api/licenses/verify  { key, gameId }
 * ให้ตัวเกม (หรือผู้ทดสอบ) ตรวจว่าคีย์ถูกต้องสำหรับเกมนี้หรือไม่
 * ตอบแค่ valid / เหตุผล ไม่เปิดเผยข้อมูลผู้ซื้อ และจำกัดจำนวนครั้งต่อ IP กันการสุ่มเดาคีย์
 */
export const licenseRouter = Router();

licenseRouter.post("/verify", async (req, res) => {
  if (!withinLimit(`verify-key:${clientIp(req)}`, 30, 15 * 60 * 1000)) {
    return res.status(429).json({ valid: false, reason: "ตรวจบ่อยเกินไป กรุณารอสักครู่" });
  }
  const parsed = z.object({ key: z.string().trim().toUpperCase(), gameId: z.string().min(1) }).safeParse(req.body ?? {});
  if (!parsed.success || !LICENSE_PATTERN.test(parsed.data.key)) {
    return res.json({ valid: false, reason: "รูปแบบคีย์ไม่ถูกต้อง" });
  }
  const { key, gameId } = parsed.data;
  const item = await prisma.orderItem.findUnique({ where: { licenseKey: key } });

  if (!item || item.gameId !== gameId || !keyMatches(key, item.gameId, item.userId)) {
    return res.json({ valid: false, reason: "ไม่พบคีย์นี้สำหรับเกมนี้" });
  }
  if (item.keyRevokedAt) return res.json({ valid: false, reason: "คีย์นี้ถูกเพิกถอนแล้ว" });
  res.json({ valid: true });
});
