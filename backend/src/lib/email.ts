import nodemailer from "nodemailer";
import { env } from "./env";

export function isEmailConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.smtpFrom);
}

const SUBJECT = {
  VERIFY_EMAIL: "รหัสยืนยันอีเมล",
  RESET_PASSWORD: "รหัสตั้งรหัสผ่านใหม่",
} as const;

/**
 * ส่งรหัส 6 หลักทางอีเมล
 * ถ้ายังไม่ได้ตั้งค่า SMTP และเปิด AUTH_DEV_SHOW_CODE=true จะพิมพ์รหัสลง console ของ backend แทน
 */
export async function sendCode(to: string, purpose: keyof typeof SUBJECT, code: string, minutes: number) {
  if (!isEmailConfigured()) {
    if (!env.devShowCode) throw new Error("SMTP_NOT_CONFIGURED");
    console.log(`\n[DEV] ${SUBJECT[purpose]} ของ ${to} คือ ${code} (อายุ ${minutes} นาที)\n`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: { user: env.smtpUser, pass: env.smtpPass },
    requireTLS: !env.smtpSecure,
  });
  await transport.sendMail({
    from: env.smtpFrom,
    to,
    subject: `${code} คือ${SUBJECT[purpose]}ของคุณ — HAFTSTAR GAME`,
    text: `${SUBJECT[purpose]}: ${code}\n\nรหัสนี้มีอายุ ${minutes} นาที และใช้ได้ครั้งเดียว\nถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#172033;line-height:1.6">
      <h2>${SUBJECT[purpose]}</h2>
      <p style="font-size:32px;font-weight:bold;letter-spacing:10px;background:#f2f5fa;border-radius:10px;padding:16px 0;text-align:center">${code}</p>
      <p>รหัสนี้มีอายุ ${minutes} นาที และใช้ได้ครั้งเดียว</p>
      <p>ถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้</p></div>`,
  });
}
