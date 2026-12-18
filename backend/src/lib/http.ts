/** จำกัดจำนวนครั้งต่อช่วงเวลา (เก็บในหน่วยความจำ พอสำหรับระบบทดลอง) */
const buckets = new Map<string, { count: number; startedAt: number }>();

export function withinLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    buckets.set(key, { count: 1, startedAt: now });
    return true;
  }
  if (current.count >= max) return false;
  current.count += 1;
  return true;
}

export const clientIp = (req: { ip?: string; socket: { remoteAddress?: string } }) =>
  req.ip || req.socket.remoteAddress || "unknown";

/** เงินบาททศนิยม 2 ตำแหน่ง เช่น 1299.5 → "1299.50" */
export const money = (value: { toString(): string } | number) => Number(value.toString()).toFixed(2);
