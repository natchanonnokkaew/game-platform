import nodemailer from "nodemailer";
import { env } from "./env";

export function isEmailConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.smtpFrom);
}

/** ตัวส่งอีเมลร่วม — สร้างใหม่ทุกครั้งที่ส่ง เพื่อให้แก้ค่าใน .env แล้วมีผลทันทีตอน dev */
function createTransport() {
  if (!isEmailConfigured()) {
    throw new Error("SMTP is not configured");
  }
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: { user: env.smtpUser, pass: env.smtpPass },
    requireTLS: !env.smtpSecure,
  });
}

/** กล่องแสดงรหัส 6 หลักในอีเมล */
function codeEmailHtml(heading: string, lead: string, code: string, minutes: number) {
  return `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033;line-height:1.6">
        <h1 style="color:#172033">${heading}</h1>
        <p>${lead}</p>
        <p style="font-size:34px;font-weight:bold;letter-spacing:10px;background:#f2f5fa;border-radius:10px;padding:18px 0;text-align:center;margin:24px 0">${code}</p>
        <p>รหัสนี้มีอายุ ${minutes} นาที และใช้ได้ครั้งเดียว</p>
        <p>ถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้</p>
      </div>
    `;
}

/** รหัสยืนยันอีเมลตอนสมัครสมาชิก */
export async function sendSignupCodeEmail(to: string, code: string, minutes: number) {
  await createTransport().sendMail({
    from: env.smtpFrom,
    to,
    subject: `${code} คือรหัสยืนยันอีเมลของคุณ — HAFTSTAR GAME`,
    text: [
      "ยืนยันอีเมลเพื่อเปิดใช้งานบัญชี HAFTSTAR GAME ของคุณ",
      `รหัสยืนยัน: ${code}`,
      `รหัสนี้มีอายุ ${minutes} นาที และใช้ได้ครั้งเดียว`,
      "ถ้าคุณไม่ได้เป็นผู้สมัคร สามารถละเว้นอีเมลฉบับนี้ได้",
    ].join("\n\n"),
    html: codeEmailHtml(
      "ยืนยันอีเมลของคุณ",
      "กรอกรหัสนี้ในหน้ายืนยันอีเมล เพื่อเปิดใช้งานบัญชี HAFTSTAR GAME ของคุณ",
      code,
      minutes
    ),
  });
}

/** รหัสยืนยันตอนเปลี่ยนอีเมล — ส่งไปที่อีเมลใหม่ */
export async function sendEmailChangeCodeEmail(to: string, code: string, minutes: number) {
  await createTransport().sendMail({
    from: env.smtpFrom,
    to,
    subject: `${code} คือรหัสยืนยันอีเมลใหม่ของคุณ — HAFTSTAR GAME`,
    text: [
      "มีคำขอเปลี่ยนอีเมลของบัญชี HAFTSTAR GAME มาเป็นอีเมลนี้",
      `รหัสยืนยัน: ${code}`,
      `รหัสนี้มีอายุ ${minutes} นาที และใช้ได้ครั้งเดียว`,
      "ถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้",
    ].join("\n\n"),
    html: codeEmailHtml(
      "ยืนยันอีเมลใหม่",
      "มีคำขอเปลี่ยนอีเมลของบัญชี HAFTSTAR GAME มาเป็นอีเมลนี้ กรอกรหัสด้านล่างในหน้าตั้งค่าบัญชีเพื่อยืนยัน",
      code,
      minutes
    ),
  });
}

/** แจ้งเตือนอีเมลเดิมว่าอีเมลบัญชีถูกเปลี่ยน */
export async function sendEmailChangedNotice(to: string, newEmail: string) {
  await createTransport().sendMail({
    from: env.smtpFrom,
    to,
    subject: "อีเมลของบัญชีคุณถูกเปลี่ยน — HAFTSTAR GAME",
    text: `อีเมลของบัญชี HAFTSTAR GAME ถูกเปลี่ยนเป็น ${newEmail}\n\nถ้าคุณไม่ได้เป็นผู้เปลี่ยน กรุณาติดต่อผู้ดูแลระบบทันที`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033;line-height:1.6">
        <h1 style="color:#172033">อีเมลของบัญชีถูกเปลี่ยน</h1>
        <p>อีเมลของบัญชี HAFTSTAR GAME ถูกเปลี่ยนเป็น <b>${newEmail}</b></p>
        <p>ถ้าคุณไม่ได้เป็นผู้เปลี่ยน กรุณาติดต่อผู้ดูแลระบบทันที</p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  await createTransport().sendMail({
    from: env.smtpFrom,
    to,
    subject: "ลิงก์ตั้งรหัสผ่านใหม่ — HAFTSTAR GAME",
    text: [
      "มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชี HAFTSTAR GAME ของคุณ",
      "เปิดลิงก์นี้ภายใน 30 นาที และใช้ได้ครั้งเดียว:",
      resetUrl,
      "ถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้",
    ].join("\n\n"),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033;line-height:1.6">
        <h1 style="color:#172033">ตั้งรหัสผ่านใหม่</h1>
        <p>เราได้รับคำขอตั้งรหัสผ่านใหม่สำหรับบัญชี HAFTSTAR GAME ของคุณ</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#c8f04a;color:#0a1324;text-decoration:none;font-weight:bold">ตั้งรหัสผ่านใหม่</a></p>
        <p>ลิงก์นี้มีอายุ 30 นาทีและใช้ได้ครั้งเดียว</p>
        <p>ถ้าคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลฉบับนี้ได้ รหัสผ่านของคุณจะไม่เปลี่ยน</p>
      </div>
    `,
  });
}
