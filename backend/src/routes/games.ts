import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth";
import { gameUpload, privateDir, publicDir, publicUrl } from "../lib/upload";

export const gamesRouter = Router();

/** ข้อมูลเกมที่หน้าร้านใช้ */
const storeSelect = {
  id: true,
  title: true,
  slug: true,
  description: true,
  price: true,
  coverUrl: true,
  screenshots: true,
  fileName: true,
  fileSize: true,
  publishedAt: true,
  category: { select: { name: true, slug: true } },
  developer: { select: { studioName: true } },
} satisfies Prisma.GameSelect;

/** GET /api/games/categories — หมวดหมู่ทั้งหมด */
gamesRouter.get("/categories", async (_req, res) => {
  res.json(await prisma.category.findMany({ orderBy: { name: "asc" } }));
});

/** GET /api/games?q=&category=&sort= — ค้นหาเกมที่วางขาย (ผู้เยี่ยมชมดูได้) */
gamesRouter.get("/", async (req, res) => {
  const { q, category, sort } = req.query as Record<string, string | undefined>;
  const games = await prisma.game.findMany({
    where: {
      status: "APPROVED",
      developer: { suspendedAt: null },
      ...(q ? { title: { contains: q.trim(), mode: "insensitive" } } : {}),
      ...(category ? { category: { slug: category } } : {}),
    },
    select: storeSelect,
    orderBy:
      sort === "price_asc" ? { price: "asc" } : sort === "price_desc" ? { price: "desc" } : { publishedAt: "desc" },
  });
  res.json(games);
});

/* ---------------- ผู้พัฒนา ---------------- */

const priceSchema = z
  .string()
  .trim()
  .regex(/^\d{1,5}(\.\d{1,2})?$/, "ราคาต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง เช่น 199.00")
  .refine((v) => Number(v) <= 99999.99, "ราคาสูงสุด 99,999.99 บาท");

const gameSchema = z.object({
  title: z.string().trim().min(2, "ชื่อเกมต้องยาวอย่างน้อย 2 ตัวอักษร").max(100),
  description: z.string().trim().min(10, "คำอธิบายต้องยาวอย่างน้อย 10 ตัวอักษร").max(5000),
  price: priceSchema,
  categoryId: z.string().min(1, "กรุณาเลือกหมวดหมู่"),
});

type Files = Record<string, Express.Multer.File[] | undefined>;

/** ลบไฟล์ที่เพิ่งอัปโหลดทิ้ง เมื่อบันทึกไม่สำเร็จ */
function discard(files: Files) {
  for (const file of Object.values(files).flat()) {
    if (file) fs.rm(file.path, () => undefined);
  }
}

/** ลบไฟล์เก่าที่ถูกแทนที่ */
function removeStored(urlOrKey: string | null | undefined, dir: string) {
  if (!urlOrKey) return;
  fs.rm(path.join(dir, path.basename(urlOrKey)), () => undefined);
}

/** ผู้พัฒนาต้องได้รับอนุมัติก่อน จึงจะเพิ่ม/แก้ไขเกมได้ */
async function approvedDeveloper(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { devStatus: true } });
  return user?.devStatus === "APPROVED";
}

const slugify = (title: string) =>
  title.trim().toLowerCase().replace(/[^\w\u0E00-\u0E7F]+/g, "-").replace(/^-+|-+$/g, "") || "game";

/** GET /api/games/mine — เกมทุกสถานะของผู้พัฒนาที่เข้าสู่ระบบ */
gamesRouter.get("/mine", requireAuth, requireRole("DEVELOPER"), async (req, res) => {
  res.json(
    await prisma.game.findMany({
      where: { developerId: req.auth!.userId },
      include: { category: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    })
  );
});

/**
 * POST /api/games — เพิ่มเกม (multipart/form-data)
 * ฟิลด์ submit=true = ส่งให้ผู้ดูแลตรวจทันที, ไม่ส่ง = บันทึกเป็นฉบับร่าง
 */
gamesRouter.post("/", requireAuth, requireRole("DEVELOPER"), gameUpload, async (req, res) => {
  const files = (req.files ?? {}) as Files;
  if (!(await approvedDeveloper(req.auth!.userId))) {
    discard(files);
    return res.status(403).json({ error: "บัญชีผู้พัฒนายังรอการอนุมัติจากผู้ดูแลระบบ" });
  }
  const parsed = gameSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    discard(files);
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const submit = req.body.submit === "true";
  const gameFile = files.gameFile?.[0];
  if (submit && (!gameFile || !files.cover?.[0])) {
    discard(files);
    return res.status(400).json({ error: "ต้องแนบไฟล์เกมและรูปปกก่อนส่งตรวจ" });
  }
  if (submit && req.body.confirmRights !== "true") {
    discard(files);
    return res.status(400).json({ error: "กรุณายืนยันว่าคุณเป็นเจ้าของลิขสิทธิ์เกมนี้" });
  }

  const { title, description, price, categoryId } = parsed.data;
  const game = await prisma.game.create({
    data: {
      developerId: req.auth!.userId,
      categoryId,
      title,
      slug: `${slugify(title)}-${Date.now().toString(36).slice(-5)}`,
      description,
      price: new Prisma.Decimal(price),
      coverUrl: files.cover?.[0] ? publicUrl(files.cover[0].filename) : null,
      screenshots: (files.screenshots ?? []).map((f) => publicUrl(f.filename)),
      fileKey: gameFile?.filename ?? null,
      fileName: gameFile?.originalname ?? null,
      fileSize: gameFile?.size ?? null,
      status: submit ? "PENDING" : "DRAFT",
    },
  });
  res.status(201).json(game);
});

/** PATCH /api/games/:id — แก้ไขเกมของตัวเอง (เกมที่อนุมัติแล้วแก้ไม่ได้) */
gamesRouter.patch("/:id", requireAuth, requireRole("DEVELOPER"), gameUpload, async (req, res) => {
  const files = (req.files ?? {}) as Files;
  const game = await prisma.game.findUnique({ where: { id: req.params.id } });
  if (!game || game.developerId !== req.auth!.userId) {
    discard(files);
    return res.status(404).json({ error: "ไม่พบเกมนี้ในบัญชีของคุณ" });
  }
  if (game.status === "APPROVED") {
    discard(files);
    return res.status(400).json({ error: "เกมที่วางขายแล้วแก้ไขไม่ได้ กรุณาติดต่อผู้ดูแลระบบ" });
  }
  const parsed = gameSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    discard(files);
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }

  const submit = req.body.submit === "true";
  const cover = files.cover?.[0];
  const gameFile = files.gameFile?.[0];
  const hasFile = Boolean(gameFile || game.fileKey);
  const hasCover = Boolean(cover || game.coverUrl);
  if (submit && (!hasFile || !hasCover)) {
    discard(files);
    return res.status(400).json({ error: "ต้องแนบไฟล์เกมและรูปปกก่อนส่งตรวจ" });
  }
  if (submit && req.body.confirmRights !== "true") {
    discard(files);
    return res.status(400).json({ error: "กรุณายืนยันว่าคุณเป็นเจ้าของลิขสิทธิ์เกมนี้" });
  }

  const { title, description, price, categoryId } = parsed.data;
  const updated = await prisma.game.update({
    where: { id: game.id },
    data: {
      title,
      description,
      categoryId,
      price: new Prisma.Decimal(price),
      ...(cover ? { coverUrl: publicUrl(cover.filename) } : {}),
      ...(files.screenshots?.length ? { screenshots: files.screenshots.map((f) => publicUrl(f.filename)) } : {}),
      ...(gameFile ? { fileKey: gameFile.filename, fileName: gameFile.originalname, fileSize: gameFile.size } : {}),
      status: submit ? "PENDING" : "DRAFT",
      rejectNote: submit ? null : game.rejectNote,
    },
  });

  if (cover) removeStored(game.coverUrl, publicDir);
  if (files.screenshots?.length) game.screenshots.forEach((url) => removeStored(url, publicDir));
  if (gameFile) removeStored(game.fileKey, privateDir);
  res.json(updated);
});

/** DELETE /api/games/:id — ลบเกมของตัวเองที่ยังไม่มีคนซื้อ */
gamesRouter.delete("/:id", requireAuth, requireRole("DEVELOPER"), async (req, res) => {
  const game = await prisma.game.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!game || game.developerId !== req.auth!.userId) return res.status(404).json({ error: "ไม่พบเกมนี้ในบัญชีของคุณ" });
  if (game._count.orderItems > 0) return res.status(400).json({ error: "เกมนี้มีผู้ซื้อแล้ว จึงลบไม่ได้" });

  await prisma.game.delete({ where: { id: game.id } });
  removeStored(game.coverUrl, publicDir);
  game.screenshots.forEach((url) => removeStored(url, publicDir));
  removeStored(game.fileKey, privateDir);
  res.status(204).end();
});

/** GET /api/games/:slug — รายละเอียดเกม (ผู้เยี่ยมชมดูได้เฉพาะเกมที่วางขาย) */
gamesRouter.get("/:slug", optionalAuth, async (req, res) => {
  const game = await prisma.game.findUnique({
    where: { slug: req.params.slug },
    select: { ...storeSelect, status: true, developerId: true, developer: { select: { studioName: true, suspendedAt: true } } },
  });
  const isOwner = game && req.auth?.userId === game.developerId;
  const visible = game && game.status === "APPROVED" && !game.developer.suspendedAt;
  if (!game || (!visible && !isOwner && req.auth?.role !== "ADMIN")) {
    return res.status(404).json({ error: "ไม่พบเกมนี้" });
  }
  const { developerId: _d, developer, ...rest } = game;
  res.json({ ...rest, developer: { studioName: developer.studioName } });
});
