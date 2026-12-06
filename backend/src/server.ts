import express from "express";
import cors from "cors";
import { env } from "./lib/env";
import { authRouter } from "./routes/auth";
import { phoneRouter } from "./routes/phone";
import { qrRouter } from "./routes/qr";
import { paymentsRouter } from "./routes/payments";
import { gamesRouter } from "./routes/games";
import { cartRouter, wishlistRouter } from "./routes/cart";
import { ordersRouter } from "./routes/orders";
import { libraryRouter } from "./routes/library";
import { reviewsRouter } from "./routes/reviews";
import { adminRouter } from "./routes/admin";
import { prisma } from "./lib/prisma";
import { uploadDir } from "./lib/upload";
import { catchAsync } from "./lib/asyncRoutes";

const app = express();

app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json());

// ไฟล์ที่ผู้พัฒนาอัปโหลด (รูปปก ภาพหน้าจอ วิดีโอ) — ตอน deploy จริงย้ายไป S3
app.use("/uploads", express.static(uploadDir, { maxAge: "1h" }));

app.get("/", (_req, res) =>
  res.json({
    name: "Game Platform API",
    health: "/api/health",
    databaseHealth: "/api/health/db",
  })
);

app.get("/api/health", (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ตรวจทั้ง API และการเชื่อมต่อ PostgreSQL ผ่าน Prisma
app.get("/api/health/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ ok: true, database: "connected" });
  } catch {
    return res.status(503).json({ ok: false, database: "disconnected" });
  }
});

app.use("/api/auth", catchAsync(authRouter));
app.use("/api/phone", catchAsync(phoneRouter));
app.use("/api/qr", catchAsync(qrRouter));
app.use("/api/payments", catchAsync(paymentsRouter));
app.use("/api/games", catchAsync(gamesRouter));
app.use("/api/cart", catchAsync(cartRouter));
app.use("/api/wishlist", catchAsync(wishlistRouter));
app.use("/api/orders", catchAsync(ordersRouter));
app.use("/api/library", catchAsync(libraryRouter));
app.use("/api/reviews", catchAsync(reviewsRouter));
app.use("/api/admin", catchAsync(adminRouter));

// ตัวจับ error กลาง — ต้องอยู่ท้ายสุด
app.use(
  (
    err: Error & { code?: string },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err);
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "ไฟล์เกมใหญ่เกิน 200 MB" });
    }
    // ฐานข้อมูลยังไม่ตรงกับ schema — มักเกิดเมื่อยังไม่ได้รัน prisma migrate deploy
    if (err.code === "P2022" || err.code === "P2021") {
      return res.status(500).json({
        error: "ฐานข้อมูลยังไม่อัปเดตตามโครงสร้างล่าสุด — ให้รัน npx prisma migrate deploy ในโฟลเดอร์ backend แล้วรีสตาร์ทเซิร์ฟเวอร์",
      });
    }
    res.status(500).json({ error: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์" });
  }
);

process.on("unhandledRejection", (reason) => {
  console.error("พบ promise ที่ไม่ได้จัดการ:", reason);
});

app.listen(env.port, () => {
  console.log(`API พร้อมใช้งานที่ http://localhost:${env.port}`);
});
