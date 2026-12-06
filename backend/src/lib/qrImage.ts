/**
 * สร้างภาพ QR เป็น data URL
 * ต้องติดตั้งก่อน: cd backend && npm install qrcode
 * ถ้ายังไม่ได้ติดตั้ง จะคืน null เพื่อให้เซิร์ฟเวอร์ทำงานต่อได้ตามปกติ
 */
export async function toQrDataUrl(text: string, width = 320): Promise<string | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const qrcode = require("qrcode") as {
      toDataURL: (text: string, options?: Record<string, unknown>) => Promise<string>;
    };
    return await qrcode.toDataURL(text, {
      margin: 1,
      width,
      color: { dark: "#0a1324", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}
