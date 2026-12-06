import { env } from "./env";

export interface SocialIdentity {
  provider: "GOOGLE" | "FACEBOOK";
  providerId: string;
  email: string | null;
  displayName: string;
  emailVerified: boolean;
}

export class SocialAuthError extends Error {}

export const googleEnabled = () => Boolean(env.googleClientId);
export const facebookEnabled = () => Boolean(env.facebookAppId);

/**
 * ตรวจ ID token ของ Google กับเซิร์ฟเวอร์ของ Google โดยตรง
 * (ไม่ต้องติดตั้งไลบรารีเพิ่ม ใช้ fetch ที่มากับ Node 18+)
 */
async function verifyGoogle(idToken: string): Promise<SocialIdentity> {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) throw new SocialAuthError("โทเคนจาก Google ไม่ถูกต้องหรือหมดอายุ");

  const data = (await res.json()) as {
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
  };

  // ต้องเป็นโทเคนที่ออกให้แอปของเราเท่านั้น
  if (!data.sub || data.aud !== env.googleClientId) {
    throw new SocialAuthError("โทเคนนี้ไม่ได้ออกให้แอปนี้");
  }

  return {
    provider: "GOOGLE",
    providerId: data.sub,
    email: data.email?.toLowerCase() ?? null,
    displayName: data.name?.trim() || data.email?.split("@")[0] || "ผู้ใช้ Google",
    emailVerified: data.email_verified === true || data.email_verified === "true",
  };
}

/** ตรวจ access token ของ Facebook ผ่าน Graph API */
async function verifyFacebook(accessToken: string): Promise<SocialIdentity> {
  const url = new URL("https://graph.facebook.com/v19.0/me");
  url.searchParams.set("fields", "id,name,email");
  url.searchParams.set("access_token", accessToken);

  const res = await fetch(url);
  if (!res.ok) throw new SocialAuthError("โทเคนจาก Facebook ไม่ถูกต้องหรือหมดอายุ");

  const data = (await res.json()) as { id?: string; name?: string; email?: string };
  if (!data.id) throw new SocialAuthError("ไม่ได้รับข้อมูลบัญชีจาก Facebook");

  return {
    provider: "FACEBOOK",
    providerId: data.id,
    email: data.email?.toLowerCase() ?? null,
    displayName: data.name?.trim() || "ผู้ใช้ Facebook",
    // Facebook ให้อีเมลเฉพาะบัญชีที่ยืนยันแล้ว
    emailVerified: Boolean(data.email),
  };
}

export async function verifySocialToken(provider: string, token: string): Promise<SocialIdentity> {
  if (provider === "GOOGLE") {
    if (!googleEnabled()) throw new SocialAuthError("ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_ID ในไฟล์ .env");
    return verifyGoogle(token);
  }
  if (provider === "FACEBOOK") {
    if (!facebookEnabled()) throw new SocialAuthError("ยังไม่ได้ตั้งค่า FACEBOOK_APP_ID ในไฟล์ .env");
    return verifyFacebook(token);
  }
  throw new SocialAuthError("ไม่รองรับผู้ให้บริการนี้");
}
