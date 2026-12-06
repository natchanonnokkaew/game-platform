/** แปลงเบอร์โทรไทยให้อยู่ในรูปแบบมาตรฐาน +66XXXXXXXXX */
export function normalizeThaiPhone(input: string): string | null {
  const digits = input.replace(/[\s()\-.]/g, "");

  // 0812345678 → +66812345678
  if (/^0\d{9}$/.test(digits)) return `+66${digits.slice(1)}`;
  // +66812345678 หรือ 66812345678
  if (/^\+?66\d{9}$/.test(digits)) return `+66${digits.replace(/^\+?66/, "")}`;

  return null;
}

/** ซ่อนกลางเบอร์ไว้ตอนแสดงผล เช่น +66 81-234-5678 → +66 81-XXX-5678 */
export function maskPhone(phone: string) {
  return phone.replace(/^(\+66)(\d{2})(\d{3})(\d{4})$/, "$1 $2-XXX-$4");
}
