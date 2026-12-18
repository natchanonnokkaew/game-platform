import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";

export type Role = "PLAYER" | "DEVELOPER" | "ADMIN";

export interface AuthPayload {
  userId: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

function readToken(req: Request): AuthPayload | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  try {
    return jwt.verify(header.slice(7), env.jwtSecret) as AuthPayload;
  } catch {
    return null;
  }
}

/** ต้องเข้าสู่ระบบ และบัญชีต้องไม่ถูกระงับ */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const payload = readToken(req);
  if (!payload) return res.status(401).json({ error: "ต้องเข้าสู่ระบบก่อน" });
  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { role: true, suspendedAt: true },
    });
    if (!user) return res.status(401).json({ error: "ไม่พบบัญชีนี้ กรุณาเข้าสู่ระบบใหม่" });
    if (user.suspendedAt) return res.status(403).json({ error: "บัญชีนี้ถูกระงับโดยผู้ดูแลระบบ" });
    // ใช้บทบาทล่าสุดจากฐานข้อมูล ไม่เชื่อค่าในโทเคนอย่างเดียว
    req.auth = { userId: payload.userId, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}

/** จำกัดตามบทบาท เช่น requireRole("ADMIN") — ใช้ต่อจาก requireAuth */
export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: "ต้องเข้าสู่ระบบก่อน" });
    if (!roles.includes(req.auth.role)) return res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงส่วนนี้" });
    next();
  };
}

/** อ่านโทเคนถ้ามี แต่ไม่บังคับ — ใช้กับหน้าที่ผู้เยี่ยมชมดูได้ */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const payload = readToken(req);
  if (payload) req.auth = payload;
  next();
}
