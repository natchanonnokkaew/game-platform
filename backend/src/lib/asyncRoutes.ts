import type { NextFunction, Request, Response, Router } from "express";

/**
 * Express 4 ไม่รู้จัก async handler ที่ throw — ถ้า Promise reject จะกลายเป็น
 * unhandledRejection แล้ว Node จะปิดโปรเซสทิ้ง (เซิร์ฟเวอร์ดับทั้งตัว)
 *
 * ฟังก์ชันนี้ห่อ handler ทุกตัวของ router ให้ส่ง error เข้าตัวจัดการกลางแทน
 * ผู้ใช้จะได้รับ 500 พร้อมข้อความ แทนที่จะเจอ "Failed to fetch" เพราะเซิร์ฟเวอร์ดับ
 */
export function catchAsync(router: Router): Router {
  type Layer = { route?: { stack: Array<{ handle: Function }> } };
  const stack = (router as unknown as { stack: Layer[] }).stack ?? [];

  for (const layer of stack) {
    if (!layer.route) continue;
    for (const item of layer.route.stack) {
      const original = item.handle;
      // handler ที่รับ 4 อาร์กิวเมนต์คือ error handler อยู่แล้ว ไม่ต้องห่อ
      if (original.length >= 4) continue;
      item.handle = (req: Request, res: Response, next: NextFunction) => {
        try {
          return Promise.resolve(original(req, res, next)).catch(next);
        } catch (error) {
          return next(error);
        }
      };
    }
  }
  return router;
}
