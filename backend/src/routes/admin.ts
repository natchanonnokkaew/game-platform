import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { money } from "../lib/http";
import { requireAuth, requireRole } from "../middleware/auth";
import { sendGameFile } from "./library";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

/** GET /api/admin/stats — ภาพรวมของร้าน */
adminRouter.get("/stats", async (_req, res) => {
  const [users, approvedGames, pendingGames, pendingDevelopers, orders, revenue] = await Promise.all([
    prisma.user.count(),
    prisma.game.count({ where: { status: "APPROVED" } }),
    prisma.game.count({ where: { status: "PENDING" } }),
    prisma.user.count({ where: { devStatus: "PENDING", emailVerifiedAt: { not: null } } }),
    prisma.order.count(),
    prisma.order.aggregate({ _sum: { total: true } }),
  ]);
  res.json({ users, approvedGames, pendingGames, pendingDevelopers, orders, revenue: money(revenue._sum.total ?? 0) });
});

/* ---------------- ตรวจเกม ---------------- */

/** GET /api/admin/games?status=PENDING */
adminRouter.get("/games", async (req, res) => {
  const status = z.enum(["PENDING", "APPROVED", "REJECTED"]).safeParse(req.query.status);
  res.json(
    await prisma.game.findMany({
      where: status.success ? { status: status.data } : { status: { not: "DRAFT" } },
      include: {
        category: { select: { name: true } },
        developer: { select: { studioName: true, email: true } },
        _count: { select: { orderItems: true } },
      },
      orderBy: { updatedAt: "desc" },
    })
  );
});

/** GET /api/admin/games/:id/download — ผู้ดูแลดาวน์โหลดไฟล์เกมมาตรวจก่อนอนุมัติ */
adminRouter.get("/games/:id/download", async (req, res) => {
  const game = await prisma.game.findUnique({ where: { id: req.params.id }, select: { fileKey: true, fileName: true } });
  if (!game) return res.status(404).json({ error: "ไม่พบเกมนี้" });
  return sendGameFile(res, game.fileKey, game.fileName);
});

/** PATCH /api/admin/games/:id/review  { approve, note? } */
adminRouter.patch("/games/:id/review", async (req, res) => {
  const parsed = z.object({ approve: z.boolean(), note: z.string().trim().max(500).optional() }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "ข้อมูลไม่ครบ" });
  const game = await prisma.game.findUnique({ where: { id: req.params.id } });
  if (!game) return res.status(404).json({ error: "ไม่พบเกมนี้" });
  if (game.status !== "PENDING") return res.status(400).json({ error: "เกมนี้ไม่ได้อยู่ในคิวรอตรวจ" });
  if (!parsed.data.approve && !parsed.data.note) return res.status(400).json({ error: "กรุณาระบุเหตุผลที่ไม่อนุมัติ" });

  res.json(
    await prisma.game.update({
      where: { id: game.id },
      data: parsed.data.approve
        ? { status: "APPROVED", publishedAt: new Date(), rejectNote: null }
        : { status: "REJECTED", rejectNote: parsed.data.note },
    })
  );
});

/** PATCH /api/admin/games/:id/unpublish — ถอดเกมออกจากร้าน (ผู้ซื้อเดิมยังดาวน์โหลดได้) */
adminRouter.patch("/games/:id/unpublish", async (req, res) => {
  const note = String(req.body?.note ?? "").trim() || "ผู้ดูแลระบบถอดออกจากร้าน";
  res.json(await prisma.game.update({ where: { id: req.params.id }, data: { status: "REJECTED", rejectNote: note } }));
});

/* ---------------- ผู้พัฒนา ---------------- */

/** GET /api/admin/developers — คำขอเปิดบัญชีผู้พัฒนาที่ยืนยันอีเมลแล้ว */
adminRouter.get("/developers", async (_req, res) => {
  res.json(
    await prisma.user.findMany({
      where: { role: "DEVELOPER", emailVerifiedAt: { not: null } },
      select: { id: true, email: true, displayName: true, studioName: true, devStatus: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    })
  );
});

/** PATCH /api/admin/developers/:id/review  { approve } */
adminRouter.patch("/developers/:id/review", async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.role !== "DEVELOPER") return res.status(404).json({ error: "ไม่พบบัญชีผู้พัฒนา" });
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { devStatus: req.body?.approve ? "APPROVED" : "REJECTED" },
  });
  res.json({ id: updated.id, devStatus: updated.devStatus });
});

/* ---------------- ผู้ใช้ ---------------- */

adminRouter.get("/users", async (_req, res) => {
  res.json(
    await prisma.user.findMany({
      select: {
        id: true, email: true, displayName: true, role: true, studioName: true, devStatus: true,
        emailVerifiedAt: true, suspendedAt: true, createdAt: true,
        _count: { select: { orders: true, games: true } },
      },
      orderBy: { createdAt: "desc" },
    })
  );
});

/** PATCH /api/admin/users/:id/status  { suspended } */
adminRouter.patch("/users/:id/status", async (req, res) => {
  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: "ไม่พบผู้ใช้" });
  if (target.role === "ADMIN") return res.status(400).json({ error: "ระงับบัญชีผู้ดูแลระบบไม่ได้" });
  const user = await prisma.user.update({
    where: { id: target.id },
    data: { suspendedAt: req.body?.suspended ? new Date() : null },
  });
  res.json({ id: user.id, suspendedAt: user.suspendedAt });
});

/* ---------------- คำสั่งซื้อและ License Key ---------------- */

adminRouter.get("/orders", async (_req, res) => {
  const orders = await prisma.order.findMany({
    include: {
      user: { select: { email: true, displayName: true } },
      items: { select: { id: true, price: true, licenseKey: true, keyRevokedAt: true, downloadCount: true, game: { select: { title: true } } } },
    },
    orderBy: { paidAt: "desc" },
    take: 200,
  });
  res.json(orders.map((o) => ({ ...o, total: money(o.total) })));
});

/** PATCH /api/admin/licenses/:itemId  { revoked } — เพิกถอน/คืนสิทธิ์คีย์ที่หลุดหรือถูกนำไปใช้ผิด */
adminRouter.patch("/licenses/:itemId", async (req, res) => {
  const item = await prisma.orderItem.update({
    where: { id: req.params.itemId },
    data: { keyRevokedAt: req.body?.revoked ? new Date() : null },
  });
  res.json({ id: item.id, keyRevokedAt: item.keyRevokedAt });
});
