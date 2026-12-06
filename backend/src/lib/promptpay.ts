/**
 * สร้าง payload QR พร้อมเพย์ตามมาตรฐาน EMVCo (Thai QR Payment)
 *
 * โครงสร้างเป็นชุด "แท็ก-ความยาว-ค่า" ต่อกัน และปิดท้ายด้วย CRC-16/CCITT-FALSE
 * อ้างอิง: EMV QR Code Specification for Payment Systems + มาตรฐาน Thai QR ของ ธปท.
 */

const field = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) — ค่าตรวจสอบของสตริง "123456789" ต้องได้ 0x29B1 */
export function crc16(input: string) {
  let crc = 0xffff;
  for (const char of input) {
    crc ^= char.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** แปลงเบอร์โทร/เลขบัตรประชาชน/เลข e-Wallet เป็นรูปแบบที่ใช้ใน QR พร้อมเพย์ */
function targetField(id: string) {
  const digits = id.replace(/\D/g, "");

  // เบอร์โทร 10 หลัก (0812345678) → 0066 + 9 หลักหลัง
  if (/^0\d{9}$/.test(digits)) return field("01", `0066${digits.slice(1)}`);
  // เบอร์โทรที่ใส่มาเป็น 66xxxxxxxxx
  if (/^66\d{9}$/.test(digits)) return field("01", `00${digits}`);
  // เลขบัตรประชาชน หรือเลขผู้เสียภาษี 13 หลัก
  if (/^\d{13}$/.test(digits)) return field("02", digits);
  // เลข e-Wallet 15 หลัก
  if (/^\d{15}$/.test(digits)) return field("03", digits);

  return null;
}

/**
 * คืนข้อความที่ต้องเอาไปเข้ารหัสเป็นภาพ QR
 * amount: จำนวนเงินบาท (ไม่ใส่ = ให้ผู้โอนกรอกเอง)
 */
export function buildPromptPayPayload(id: string, amount?: number): string | null {
  const target = targetField(id);
  if (!target) return null;

  const parts = [
    field("00", "01"),
    // 11 = QR ใช้ซ้ำได้, 12 = ใช้ครั้งเดียว (ระบุจำนวนเงินมาด้วยถือเป็นรายการเดียว)
    field("01", amount && amount > 0 ? "12" : "11"),
    field("29", field("00", "A000000677010111") + target),
    field("53", "764"), // สกุลเงินบาท (ISO 4217)
    ...(amount && amount > 0 ? [field("54", amount.toFixed(2))] : []),
    field("58", "TH"),
  ];

  const payloadWithoutCrc = `${parts.join("")}6304`;
  return `${payloadWithoutCrc}${crc16(payloadWithoutCrc)}`;
}
