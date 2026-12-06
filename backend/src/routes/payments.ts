import { Router } from "express";
import { z } from "zod";
import { env } from "../lib/env";
import { buildPromptPayPayload } from "../lib/promptpay";
import { toQrDataUrl } from "../lib/qrImage";
import { requireAuth } from "../middleware/auth";

export const paymentsRouter = Router();

/**
 * QR พร้อมเพย์สำหรับจ่ายเงินจริง
 *
 * ระบบไม่รู้ว่าโอนสำเร็จหรือยัง เพราะยังไม่ได้ต่อ API ของธนาคาร
 * การยืนยันคำสั่งซื้อจึงยังเป็นการกดยืนยันเองเหมือนเดิม
 */
paymentsRouter.get("/promptpay", requireAuth, async (req, res) => {
  const parsed = z
    .object({ amount: z.coerce.number().positive().max(2_000_000) })
    .safeParse({ amount: req.query.amount });
  if (!parsed.success) return res.status(400).json({ error: "จำนวนเงินไม่ถูกต้อง" });

  if (!env.promptpayId) {
    return res.json({
      configured: false,
      message: "ยังไม่ได้ตั้งค่า PROMPTPAY_ID ใน .env จึงยังสร้าง QR จ่ายเงินจริงไม่ได้",
    });
  }

  const payload = buildPromptPayPayload(env.promptpayId, parsed.data.amount);
  if (!payload) {
    return res.status(500).json({
      error: "PROMPTPAY_ID ไม่ถูกต้อง ต้องเป็นเบอร์โทร 10 หลัก เลขบัตรประชาชน 13 หลัก หรือเลข e-Wallet 15 หลัก",
    });
  }

  res.json({
    configured: true,
    amount: parsed.data.amount,
    payload,
    qrDataUrl: await toQrDataUrl(payload, 360),
    accountName: env.promptpayName || null,
  });
});
