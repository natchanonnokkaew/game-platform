import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { money } from "../lib/http";
import { makeLicenseKey } from "../lib/license";
import { requireAuth } from "../middleware/auth";

export const ordersRouter = Router();
ordersRouter.use(requireAuth);

/**
 * ระบบชำระเงินจำลอง — ไม่มีการตัดเงินจริง และไม่เก็บเลขบัตรลงฐานข้อมูล
 *   CARD : ตรวจแค่รูปแบบเลขบัตร (Luhn) วันหมดอายุ และ CVV
 *          บัตรทดสอบ 4000 0000 0000 0002 = จำลองธนาคารปฏิเสธ
 *   QR   : จำลองว่าสแกนจ่ายสำเร็จ
 */
export const DECLINED_TEST_CARD = "4000000000000002";

function luhnValid(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

const checkoutSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("CARD"),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "กรุณายอมรับข้อกำหนดการใช้งานก่อนชำระเงิน" }) }),
    card: z.object({
      number: z.string().transform((v) => v.replace(/\D/g, "")),
      expiry: z.string().trim().regex(/^(0[1-9]|1[0-2])\/\d{2}$/, "วันหมดอายุต้องเป็นรูปแบบ MM/YY"),
      cvv: z.string().trim().regex(/^\d{3}$/, "CVV ต้องเป็นตัวเลข 3 หลัก"),
      name: z.string().trim().min(2, "กรุณากรอกชื่อบนบัตร"),
    }),
  }),
  z.object({
    method: z.literal("QR"),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "กรุณายอมรับข้อกำหนดการใช้งานก่อนชำระเงิน" }) }),
  }),
]);

/** สร้างเลขคำสั่งซื้อ เช่น HS-20261218-4F7A2C */
const orderNumber = () =>
  `HS-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

/**
 * POST /api/orders/checkout — ชำระเงินจำลองสินค้าทั้งตะกร้า
 * สำเร็จแล้วทำใน transaction เดียว: สร้างคำสั่งซื้อ → ออก License Key → เกมเข้าคลัง → ล้างตะกร้า
 */
ordersRouter.post("/checkout", async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const body = parsed.data;
  const userId = req.auth!.userId;

  if (body.method === "CARD") {
    const { number, expiry } = body.card;
    if (number.length !== 16 || !luhnValid(number)) {
      return res.status(400).json({ error: "เลขบัตรไม่ถูกต้อง (ระบบจำลอง ใช้บัตรทดสอบ 4242 4242 4242 4242 ได้)" });
    }
    const [mm, yy] = expiry.split("/").map(Number);
    if (new Date(2000 + yy, mm, 1) <= new Date()) return res.status(400).json({ error: "บัตรหมดอายุแล้ว" });
    if (number === DECLINED_TEST_CARD) {
      return res.status(402).json({ error: "การชำระเงินถูกปฏิเสธ (บัตรทดสอบสำหรับกรณีล้มเหลว) ยังไม่มีการสร้างคำสั่งซื้อ" });
    }
  }

  const cart = await prisma.cartItem.findMany({ where: { userId }, include: { game: true } });
  if (cart.length === 0) return res.status(400).json({ error: "ตะกร้าว่าง" });
  const unavailable = cart.find((item) => item.game.status !== "APPROVED");
  if (unavailable) return res.status(400).json({ error: `เกม "${unavailable.game.title}" ไม่ได้วางจำหน่ายแล้ว กรุณานำออกจากตะกร้า` });

  // ราคาและยอดรวมคำนวณจากฐานข้อมูลเสมอ ไม่เชื่อค่าที่หน้าเว็บส่งมา
  const total = cart.reduce((sum, item) => sum.plus(item.game.price), new Prisma.Decimal(0));

  try {
    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: orderNumber(),
          userId,
          total,
          payMethod: body.method,
          paymentRef: `SIM-${crypto.randomUUID()}`,
        },
      });
      for (const item of cart) {
        // UNIQUE(licenseKey) รับประกันความไม่ซ้ำ ถ้าชนกัน (แทบเป็นไปไม่ได้) transaction จะย้อนกลับทั้งหมด
        await tx.orderItem.create({
          data: {
            orderId: created.id,
            userId,
            gameId: item.gameId,
            price: item.game.price,
            licenseKey: makeLicenseKey(item.gameId, userId),
          },
        });
      }
      await tx.cartItem.deleteMany({ where: { userId } });
      return created;
    });

    const full = await prisma.order.findUnique({
      where: { id: order.id },
      include: { items: { include: { game: { select: { title: true, slug: true } } } } },
    });
    res.status(201).json(full);
  } catch (error) {
    // UNIQUE(userId, gameId): มีเกมนี้ในคลังแล้ว (เช่น กดจ่ายซ้ำสองแท็บ)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "มีเกมในตะกร้าที่คุณซื้อไปแล้ว กรุณาตรวจสอบตะกร้าใหม่" });
    }
    throw error;
  }
});

/** GET /api/orders — ประวัติการสั่งซื้อของตัวเอง */
ordersRouter.get("/", async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.auth!.userId },
    include: { items: { select: { price: true, game: { select: { title: true, slug: true } } } } },
    orderBy: { paidAt: "desc" },
  });
  res.json(orders.map((o) => ({ ...o, total: money(o.total) })));
});
