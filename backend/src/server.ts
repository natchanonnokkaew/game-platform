import express from "express";
import cors from "cors";
import { env } from "./lib/env";
import { prisma } from "./lib/prisma";
import { publicDir } from "./lib/upload";
import { catchAsync } from "./lib/asyncRoutes";
import { authRouter } from "./routes/auth";
import { gamesRouter } from "./routes/games";
import { cartRouter } from "./routes/cart";
import { ordersRouter } from "./routes/orders";
import { libraryRouter, licenseRouter } from "./routes/library";
import { adminRouter } from "./routes/admin";

const app = express();
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());

// รูปปกและภาพหน้าจอเท่านั้นที่เปิดสาธารณะ — ไฟล์เกมอยู่ใน uploads/private ดาวน์โหลดผ่าน API ที่ตรวจสิทธิ์
app.use("/uploads", express.static(publicDir, { maxAge: "1h" }));

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, database: "connected" });
  } catch {
    res.status(503).json({ ok: false, database: "disconnected" });
  }
});

app.use("/api/auth", catchAsync(authRouter));
app.use("/api/games", catchAsync(gamesRouter));
app.use("/api/cart", catchAsync(cartRouter));
app.use("/api/orders", catchAsync(ordersRouter));
app.use("/api/library", catchAsync(libraryRouter));
app.use("/api/licenses", catchAsync(licenseRouter));
app.use("/api/admin", catchAsync(adminRouter));

app.use("/api", (_req, res) => res.status(404).json({ error: "ไม่พบ API นี้" }));

// ตัวจับ error กลาง — ต้องอยู่ท้ายสุด
app.use((err: Error & { code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: `ไฟล์ใหญ่เกิน ${env.maxGameFileMB} MB (ระบบทดลอง ใช้ไฟล์เกมขนาดเล็ก)` });
  }
  if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") {
    return res.status(400).json({ error: "จำนวนไฟล์เกินกำหนด (ภาพหน้าจอไม่เกิน 5 รูป)" });
  }
  if (err.message === "IMAGE_ONLY") return res.status(400).json({ error: "รูปปกและภาพหน้าจอต้องเป็นไฟล์รูปภาพ" });
  if (err.code === "P2021" || err.code === "P2022") {
    return res.status(500).json({ error: "ฐานข้อมูลยังไม่ตรงกับโครงสร้างล่าสุด — รัน npm run db:reset ในโฟลเดอร์ backend" });
  }
  console.error(err);
  res.status(500).json({ error: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์" });
});

app.listen(env.port, () => console.log(`API พร้อมใช้งานที่ http://localhost:${env.port}`));
