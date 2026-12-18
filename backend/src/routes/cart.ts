import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { money } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const cartRouter = Router();
cartRouter.use(requireAuth);

/** GET /api/cart — รายการในตะกร้า + ยอดรวม (คำนวณจากราคาในฐานข้อมูล) */
cartRouter.get("/", async (req, res) => {
  const items = await prisma.cartItem.findMany({
    where: { userId: req.auth!.userId },
    include: { game: { select: { id: true, title: true, slug: true, price: true, coverUrl: true, status: true } } },
    orderBy: { addedAt: "asc" },
  });
  const total = items.reduce((sum, item) => sum.plus(item.game.price), new Prisma.Decimal(0));
  res.json({ items, total: money(total) });
});

/** POST /api/cart  { gameId } */
cartRouter.post("/", async (req, res) => {
  const parsed = z.object({ gameId: z.string().min(1) }).safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "ต้องระบุเกม" });
  const userId = req.auth!.userId;
  const { gameId } = parsed.data;

  const game = await prisma.game.findUnique({ where: { id: gameId }, select: { status: true, developerId: true } });
  if (!game || game.status !== "APPROVED") return res.status(404).json({ error: "เกมนี้ยังไม่วางจำหน่าย" });
  if (game.developerId === userId) return res.status(400).json({ error: "ซื้อเกมของตัวเองไม่ได้" });
  if (await prisma.orderItem.findUnique({ where: { userId_gameId: { userId, gameId } } })) {
    return res.status(409).json({ error: "คุณมีเกมนี้ในคลังแล้ว" });
  }

  await prisma.cartItem.upsert({
    where: { userId_gameId: { userId, gameId } },
    create: { userId, gameId },
    update: {},
  });
  res.status(201).json({ ok: true });
});

/** DELETE /api/cart/:gameId */
cartRouter.delete("/:gameId", async (req, res) => {
  await prisma.cartItem.deleteMany({ where: { userId: req.auth!.userId, gameId: req.params.gameId } });
  res.status(204).end();
});
