// ตัวกลางเรียก API ของแอป — จัดเก็บ token ตามตัวเลือกจดจำการเข้าสู่ระบบ
const TOKEN_KEY = "gp_token";
const USER_KEY = "gp_user";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: "PLAYER" | "DEVELOPER" | "ADMIN";
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  message?: string;
}

/** ผลลัพธ์ตอนสมัคร/ขอเปลี่ยนอีเมล — ยังไม่ได้ token ต้องยืนยันรหัสก่อน */
export interface PendingVerification {
  pendingVerification: true;
  email: string;
  expiresInMinutes: number;
  message: string;
}

export const auth = {
  get token() {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  },
  get user(): AuthUser | null {
    const value = localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_KEY);
    if (!value) return null;
    try {
      return JSON.parse(value) as AuthUser;
    } catch {
      return null;
    }
  },
  set(token: string, user?: AuthUser, remember = true) {
    const storage = remember ? localStorage : sessionStorage;
    const otherStorage = remember ? sessionStorage : localStorage;
    otherStorage.removeItem(TOKEN_KEY);
    otherStorage.removeItem(USER_KEY);
    storage.setItem(TOKEN_KEY, token);
    if (user) storage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  },
};

/** ข้อผิดพลาดจาก API ที่พก status และ code ของฝั่ง backend มาด้วย */
export class ApiError extends Error {
  status: number;
  code?: string;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = typeof data.code === "string" ? data.code : undefined;
    this.data = data;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (auth.token) headers.set("Authorization", `Bearer ${auth.token}`);

  const res = await fetch(`/api${path}`, { ...init, headers });

  if (res.status === 204) return undefined as T;

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message = typeof data.error === "string" ? data.error : `เกิดข้อผิดพลาด (${res.status})`;
    throw new ApiError(message, res.status, data);
  }
  return data as T;
}

// ---------- ชนิดข้อมูลที่ frontend/backend ใช้ร่วมกัน ----------

export type Role = "PLAYER" | "DEVELOPER" | "ADMIN";

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
}

export interface Game {
  id: string;
  title: string;
  slug: string;
  description: string;
  priceTHB: string;
  coverUrl: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  avgRating?: number | null;
  reviewCount?: number;
  developer?: { studioName: string };
}
