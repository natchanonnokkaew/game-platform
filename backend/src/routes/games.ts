import { Router } from "express";
import { prisma } from "../lib/prisma";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth";
import { gameMediaUpload, publicUrl } from "../lib/upload";

export const gamesRouter = Router();

/** GET /api/games — ค้นหา/กรองเกม (guest ดูได้) */
gamesRouter.get("/", optionalAuth, async (req, res) => {
  const { q, category, minPrice, maxPrice, sort } = req.query as Record<string, string>;

  const games = await prisma.game.findMany({
    where: {
      status: "APPROVED",
      // ผู้พัฒนาที่ถูกระงับ เกมจะถูกซ่อนจากหน้าร้าน
      developer: { user: { suspendedAt: null } },
      ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
      ...(category ? { categories: { some: { slug: category } } } : {}),
      ...(minPrice || maxPrice
        ? {
            priceTHB: {
              ...(minPrice ? { gte: Number(minPrice) } : {}),
              ...(maxPrice ? { lte: Number(maxPrice) } : {}),
            },
          }
        : {}),
    },
    include: {
      categories: { select: { name: true, slug: true } },
      developer: { select: { studioName: true } },
      reviews: { select: { rating: true } },
      screenshots: { orderBy: { order: "asc" }, select: { url: true } },
    },
    orderBy:
      sort === "price_asc"
        ? { priceTHB: "asc" }
        : sort === "price_desc"
          ? { priceTHB: "desc" }
          : { publishedAt: "desc" },
  });

  res.json(
    games.map(({ reviews, ...game }) => ({
      ...game,
      reviewCount: reviews.length,
      avgRating: reviews.length
        ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2))
        : null,
    }))
  );
});

/** GET /api/games/:slug — รายละเอียดเกม */
gamesRouter.get("/:slug", optionalAuth, async (req, res) => {
  const game = await prisma.game.findUnique({
    where: { slug: req.params.slug },
    include: {
      categories: true,
      screenshots: { orderBy: { order: "asc" } },
      developer: { select: { id: true, studioName: true, description: true } },
      reviews: {
        include: {
          user: { select: { id: true, displayName: true, avatarUrl: true } },
          replies: { include: { author: { select: { displayName: true, role: true } } } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!game || (game.status !== "APPROVED" && req.auth?.role !== "ADMIN")) {
    return res.status(404).json({ error: "ไม่พบเกมนี้" });
  }
  res.json(game);
});

/** ไฟล์ที่ multer แยกไว้ตามชื่อฟิลด์ */
type UploadedFiles = Record<string, Express.Multer.File[] | undefined>;

const slugify = (title: string) =>
  title.trim().toLowerCase().replace(/[^\w\u0E00-\u0E7F]+/g, "-").replace(/^-+|-+$/g, "") || "game";

/**
 * หา id ของหมวดหมู่ตามชื่อ (สร้างใหม่ถ้ายังไม่มี) — เลือกได้หลายหมวดต่อหนึ่งเกม
 * multer/urlencoded ส่งมาเป็น string เดียวเมื่อเลือกหมวดเดียว จึงต้องรองรับทั้งสองแบบ
 */
async function categoryIds(input: unknown) {
  const names = (Array.isArray(input) ? input : [input])
    .map((name) => String(name ?? "").trim())
    .filter(Boolean);

  const ids: string[] = [];
  for (const name of [...new Set(names)]) {
    const category = await prisma.category.upsert({
      where: { name },
      create: { name, slug: slugify(name) },
      update: {},
    });
    ids.push(category.id);
  }
  return ids;
}

/** POST /api/games — ผู้พัฒนาอัปโหลดเกม (ไฟล์เกมไม่เกิน 200 MB) */
gamesRouter.post("/", requireAuth, requireRole("DEVELOPER"), gameMediaUpload, async (req, res) => {
  const profile = await prisma.developerProfile.findUnique({ where: { userId: req.auth!.userId } });
  if (!profile) return res.status(404).json({ error: "ไม่พบโปรไฟล์ผู้พัฒนา" });
  if (profile.status !== "APPROVED") {
    return res.status(403).json({ error: "บัญชีผู้พัฒนายังรอการอนุมัติจากผู้ดูแลระบบ" });
  }

  const { title, description, priceTHB, genres, minSpec, recSpec, videoLink } = req.body;
  if (!title || !description || priceTHB === undefined) {
    return res.status(400).json({ error: "กรอกชื่อเกม คำอธิบาย และราคาให้ครบ" });
  }

  const files = (req.files ?? {}) as UploadedFiles;
  const catIds = await categoryIds(genres);
  // slug ต้องไม่ซ้ำ — ต่อท้ายด้วยเลขเวลาเพื่อความปลอดภัย
  const slug = `${slugify(title)}-${Date.now().toString(36).slice(-4)}`;

  const game = await prisma.game.create({
    data: {
      title: String(title).trim(),
      slug,
      description: String(description).trim(),
      priceTHB,
      minSpec,
      recSpec,
      developerId: profile.id,
      status: "PENDING", // รอ admin ตรวจสอบก่อนวางจำหน่าย
      coverUrl: files.cover?.[0] ? publicUrl(files.cover[0].filename) : undefined,
      videoUrl: files.video?.[0] ? publicUrl(files.video[0].filename) : (videoLink || undefined),
      fileKey: files.gameFile?.[0]?.filename,
      fileName: files.gameFile?.[0]?.originalname,
      fileSize: files.gameFile?.[0]?.size,
      categories: catIds.length ? { connect: catIds.map((id) => ({ id })) } : undefined,
      screenshots: files.screenshots?.length
        ? { create: files.screenshots.map((file, order) => ({ url: publicUrl(file.filename), order })) }
        : undefined,
    },
    include: { categories: true, screenshots: true },
  });

  res.status(201).json(game);
});

/** PATCH /api/games/:id — ผู้พัฒนาแก้ไขเกมของตัวเอง (แก้เกมที่ถูกปฏิเสธ = ส่งตรวจใหม่) */
gamesRouter.patch("/:id", requireAuth, requireRole("DEVELOPER", "ADMIN"), gameMediaUpload, async (req, res) => {
  const game = await prisma.game.findUnique({ where: { id: req.params.id }, include: { developer: true } });
  if (!game) return res.status(404).json({ error: "ไม่พบเกมนี้" });

  if (req.auth!.role !== "ADMIN" && game.developer.userId !== req.auth!.userId) {
    return res.status(403).json({ error: "แก้ไขได้เฉพาะเกมของตัวเอง" });
  }

  const { title, description, priceTHB, genres, minSpec, recSpec, videoLink, removeVideo } = req.body;
  const files = (req.files ?? {}) as UploadedFiles;
  const catIds = genres === undefined ? [] : await categoryIds(genres);

  // ภาพหน้าจอ: ส่งชุดใหม่มาเมื่อไหร่ ให้แทนที่ของเดิมทั้งหมด
  if (files.screenshots?.length) {
    await prisma.gameScreenshot.deleteMany({ where: { gameId: game.id } });
  }

  const updated = await prisma.game.update({
    where: { id: game.id },
    data: {
      ...(title ? { title: String(title).trim() } : {}),
      ...(description ? { description: String(description).trim() } : {}),
      ...(priceTHB !== undefined ? { priceTHB } : {}),
      ...(minSpec !== undefined ? { minSpec } : {}),
      ...(recSpec !== undefined ? { recSpec } : {}),
      ...(files.cover?.[0] ? { coverUrl: publicUrl(files.cover[0].filename) } : {}),
      ...(files.video?.[0]
        ? { videoUrl: publicUrl(files.video[0].filename) }
        : removeVideo === "true"
          ? { videoUrl: null }
          : videoLink
            ? { videoUrl: String(videoLink) }
            : {}),
      ...(files.gameFile?.[0]
        ? {
            fileKey: files.gameFile[0].filename,
            fileName: files.gameFile[0].originalname,
            fileSize: files.gameFile[0].size,
          }
        : {}),
      ...(catIds.length ? { categories: { set: catIds.map((id) => ({ id })) } } : {}),
      ...(files.screenshots?.length
        ? { screenshots: { create: files.screenshots.map((file, order) => ({ url: publicUrl(file.filename), order })) } }
        : {}),
      // แก้เกมที่ถูกปฏิเสธ = ส่งกลับเข้าคิวตรวจอีกครั้ง
      ...(game.status === "REJECTED" ? { status: "PENDING" as const, rejectNote: null } : {}),
    },
    include: { categories: true, screenshots: true },
  });

  res.json(updated);
});

/** DELETE /api/games/:id — ผู้พัฒนาลบเกมของตัวเอง (หรือผู้ดูแลระบบลบได้) */
gamesRouter.delete("/:id", requireAuth, requireRole("DEVELOPER", "ADMIN"), async (req, res) => {
  const game = await prisma.game.findUnique({ where: { id: req.params.id }, include: { developer: true } });
  if (!game) return res.status(404).json({ error: "ไม่พบเกมนี้" });
  if (req.auth!.role !== "ADMIN" && game.developer.userId !== req.auth!.userId) {
    return res.status(403).json({ error: "ลบได้เฉพาะเกมของตัวเอง" });
  }

  await prisma.game.delete({ where: { id: game.id } });
  res.status(204).end();
});

/** GET /api/games/mine/list — เกมของผู้พัฒนาคนนี้ + สถานะอนุมัติ + ยอดขาย */
gamesRouter.get("/mine/list", requireAuth, requireRole("DEVELOPER"), async (req, res) => {
  const profile = await prisma.developerProfile.findUnique({
    where: { userId: req.auth!.userId },
  });
  if (!profile) return res.status(404).json({ error: "ไม่พบโปรไฟล์ผู้พัฒนา" });

  const games = await prisma.game.findMany({
    where: { developerId: profile.id },
    include: {
      orderItems: { where: { order: { status: "PAID" } }, select: { priceTHB: true } },
      categories: { select: { name: true, slug: true } },
      screenshots: { orderBy: { order: "asc" }, select: { url: true } },
      developer: { select: { studioName: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json(
    games.map(({ orderItems, ...game }) => ({
      ...game,
      unitsSold: orderItems.length,
      revenueTHB: orderItems.reduce((sum, item) => sum + Number(item.priceTHB), 0),
    }))
  );
});
