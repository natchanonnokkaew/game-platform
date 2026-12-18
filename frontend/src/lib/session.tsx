import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, auth, type AuthUser } from "./api";

/**
 * สถานะร่วมของทั้งเว็บ: ผู้ใช้ที่เข้าสู่ระบบ + จำนวนเกมในตะกร้า
 * ผู้เยี่ยมชม (ยังไม่เข้าสู่ระบบ) ดูร้านค้าได้ แต่ต้องเข้าสู่ระบบก่อนใส่ตะกร้า
 */
interface Session {
  user: AuthUser | null;
  cartIds: string[];
  ownedIds: string[];
  signIn: (token: string, user: AuthUser) => void;
  signOut: () => void;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(auth.token ? auth.user : null);
  const [cartIds, setCartIds] = useState<string[]>([]);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    if (!auth.token) {
      setUser(null);
      setCartIds([]);
      setOwnedIds([]);
      return;
    }
    try {
      const [cart, library] = await Promise.all([
        api<{ items: Array<{ gameId: string }> }>("/cart"),
        api<Array<{ gameId: string }>>("/library"),
      ]);
      setCartIds(cart.items.map((i) => i.gameId));
      setOwnedIds(library.map((i) => i.gameId));
    } catch {
      // โทเคนหมดอายุหรือบัญชีถูกระงับ
      if (!auth.token) setUser(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    (token: string, next: AuthUser) => {
      auth.set(token, next);
      setUser(next);
      void refresh();
    },
    [refresh]
  );

  const signOut = useCallback(() => {
    auth.clear();
    setUser(null);
    setCartIds([]);
    setOwnedIds([]);
  }, []);

  const value = useMemo(() => ({ user, cartIds, ownedIds, signIn, signOut, refresh }), [user, cartIds, ownedIds, signIn, signOut, refresh]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession ต้องอยู่ภายใน <SessionProvider>");
  return ctx;
}

/** ลิงก์เข้าสู่ระบบที่พากลับมาหน้าเดิม */
export const loginHref = (path: string) => (path && path !== "/" ? `/login?next=${encodeURIComponent(path)}` : "/login");
