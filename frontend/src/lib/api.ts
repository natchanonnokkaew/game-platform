// ตัวกลางเรียก API — เก็บโทเคนใน localStorage
const TOKEN_KEY = "hs_token";
const USER_KEY = "hs_user";

export type Role = "PLAYER" | "DEVELOPER" | "ADMIN";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
}

export const auth = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user(): AuthUser | null {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) ?? "null") as AuthUser | null;
    } catch {
      return null;
    }
  },
  set(token: string, user: AuthUser) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (auth.token) headers.set("Authorization", `Bearer ${auth.token}`);

  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // โทเคนหมดอายุ → ออกจากระบบให้อัตโนมัติ
    if (res.status === 401 && auth.token) auth.clear();
    throw new ApiError(typeof data.error === "string" ? data.error : `เกิดข้อผิดพลาด (${res.status})`, res.status, data);
  }
  return data as T;
}

/** ดาวน์โหลดไฟล์ที่ต้องใช้โทเคน (ไฟล์เกมไม่มีลิงก์สาธารณะ) */
export async function downloadFile(path: string, fallbackName: string) {
  const res = await fetch(`/api${path}`, { headers: auth.token ? { Authorization: `Bearer ${auth.token}` } : {} });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "ดาวน์โหลดไม่สำเร็จ");
  }
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") ?? "");
  const name = match ? decodeURIComponent(match[1] ?? match[2]) : fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- ชนิดข้อมูลที่ใช้ร่วมกับ backend ---------- */

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Game {
  id: string;
  title: string;
  slug: string;
  description: string;
  /** ทศนิยม 2 ตำแหน่ง เช่น "199.00" */
  price: string;
  coverUrl: string | null;
  screenshots: string[];
  fileName: string | null;
  fileSize: number | null;
  publishedAt: string | null;
  category: { name: string; slug?: string };
  developer: { studioName: string | null };
}

export type GameStatus = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED";

export interface MyGame extends Omit<Game, "category" | "developer"> {
  status: GameStatus;
  rejectNote: string | null;
  categoryId: string;
  category: { id: string; name: string };
  updatedAt: string;
}

export interface LibraryItem {
  id: string;
  gameId: string;
  price: string;
  licenseKey: string;
  keyRevokedAt: string | null;
  downloadCount: number;
  order: { orderNumber: string; paidAt: string };
  game: Pick<Game, "id" | "title" | "slug" | "coverUrl" | "fileName" | "fileSize" | "developer">;
}

export interface Order {
  id: string;
  orderNumber: string;
  total: string;
  payMethod: "CARD" | "QR";
  paymentRef: string;
  paidAt: string;
  items: Array<{ price: string; licenseKey?: string; game: { title: string; slug: string } }>;
}
