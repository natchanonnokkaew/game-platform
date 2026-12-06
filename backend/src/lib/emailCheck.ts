import { lookup, resolveMx } from "node:dns/promises";

/**
 * ตรวจว่าอีเมลที่กรอกมาเป็นอีเมลที่ใช้งานได้จริงหรือไม่ ก่อนจะส่งรหัสยืนยันไปให้
 *
 * ตรวจ 3 ชั้น:
 *   1. รูปแบบอีเมล และอักขระที่ใช้ไม่ได้
 *   2. โดเมนอีเมลชั่วคราว (disposable) ที่สมัครทิ้งได้ฟรี
 *   3. โดเมนนั้นมีเซิร์ฟเวอร์รับอีเมลจริงไหม (DNS MX record)
 *
 * ชั้นสุดท้ายคือการ "ส่งรหัสเข้าอีเมลนั้น" ซึ่งอยู่ในขั้นตอนสมัคร — ถ้าอีเมลไม่มีอยู่จริง
 * ผู้สมัครจะไม่ได้รับรหัสและยืนยันบัญชีไม่ได้
 */

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** โดเมนอีเมลใช้แล้วทิ้งที่พบบ่อย — ปิดช่องสมัครด้วยอีเมลปลอม */
const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com", "20minutemail.com", "dispostable.com", "emailondeck.com",
  "fakeinbox.com", "getairmail.com", "getnada.com", "guerrillamail.com",
  "guerrillamail.info", "harakirimail.com", "inboxbear.com", "mailcatch.com",
  "maildrop.cc", "mailinator.com", "mailnesia.com", "mintemail.com",
  "moakt.com", "mohmal.com", "mytemp.email", "sharklasers.com", "spam4.me",
  "temp-mail.org", "tempail.com", "tempinbox.com", "tempmail.com",
  "tempmail.net", "tempmailo.com", "throwawaymail.com", "trashmail.com",
  "yopmail.com", "yopmail.fr", "mailtemp.net", "email-temp.com",
  "burnermail.io", "fakemail.net", "trash-mail.com", "tmpmail.org",
]);

/** โดเมนตัวอย่างตามมาตรฐาน RFC 2606 — ใช้สมัครจริงไม่ได้ */
const RESERVED_DOMAINS = new Set([
  "example.com", "example.net", "example.org", "test.com", "invalid",
  "localhost", "test", "example", "local", "domain.com", "email.com",
]);

export class EmailNotUsableError extends Error {}

/** โดเมนนี้มีเซิร์ฟเวอร์รับอีเมลอยู่จริงหรือไม่ */
async function domainAcceptsMail(domain: string) {
  try {
    const mx = await resolveMx(domain);
    if (mx.some((record) => record.exchange)) return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // โดเมนไม่มีอยู่จริง หรือไม่มี MX เลย — ตอบได้แน่ชัดว่าส่งอีเมลไม่ถึง
    if (code !== "ENOTFOUND" && code !== "ENODATA" && code !== "NXDOMAIN") {
      // DNS ล่มหรือเน็ตมีปัญหา — ไม่ฟันธงว่าอีเมลผิด ปล่อยผ่านไปให้ขั้นส่งอีเมลตัดสิน
      return true;
    }
  }
  // บางโดเมนไม่มี MX แต่รับอีเมลที่ A/AAAA record ได้ตามมาตรฐาน
  try {
    await lookup(domain);
    return true;
  } catch {
    return false;
  }
}

/**
 * คืนอีเมลรูปแบบมาตรฐาน (ตัดช่องว่าง + ตัวพิมพ์เล็ก) ถ้าใช้งานได้จริง
 * โยน EmailNotUsableError พร้อมข้อความภาษาไทยถ้าใช้ไม่ได้
 */
export async function assertUsableEmail(input: string): Promise<string> {
  const email = input.trim().toLowerCase();

  if (!EMAIL_RE.test(email) || email.length > 254) {
    throw new EmailNotUsableError("รูปแบบอีเมลไม่ถูกต้อง");
  }

  const domain = email.slice(email.lastIndexOf("@") + 1);

  if (RESERVED_DOMAINS.has(domain)) {
    throw new EmailNotUsableError("โดเมนนี้เป็นโดเมนตัวอย่าง ใช้สมัครจริงไม่ได้ กรุณาใช้อีเมลที่คุณเปิดอ่านได้จริง");
  }
  if (DISPOSABLE_DOMAINS.has(domain)) {
    throw new EmailNotUsableError("ไม่รับอีเมลชั่วคราว (ใช้แล้วทิ้ง) กรุณาใช้อีเมลส่วนตัวที่ใช้งานจริง");
  }
  if (!(await domainAcceptsMail(domain))) {
    throw new EmailNotUsableError(`ไม่พบเซิร์ฟเวอร์อีเมลของโดเมน ${domain} — กรุณาตรวจสอบว่าพิมพ์อีเมลถูกต้อง`);
  }

  return email;
}
