/** ราคาเงินบาท ทศนิยม 2 ตำแหน่งเสมอ เช่น "฿1,299.50" */
export const baht = (value: string | number) =>
  `฿${Number(value).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const thaiDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const fileSize = (bytes: number | null | undefined) => {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const STATUS_LABEL = {
  DRAFT: "ฉบับร่าง",
  PENDING: "รอตรวจสอบ",
  APPROVED: "วางขายแล้ว",
  REJECTED: "ไม่อนุมัติ",
} as const;

export const STATUS_TONE = {
  DRAFT: "muted",
  PENDING: "warn",
  APPROVED: "ok",
  REJECTED: "danger",
} as const;
