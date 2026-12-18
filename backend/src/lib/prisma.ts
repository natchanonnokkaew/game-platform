import { Prisma, PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === "production" ? ["error"] : ["warn", "error"],
});

// ทุกช่อง Decimal ในระบบเป็นจำนวนเงิน → ส่งออกเป็นทศนิยม 2 ตำแหน่งเสมอ เช่น "199.00"
Prisma.Decimal.prototype.toJSON = function toJSON() {
  return this.toFixed(2);
};
