import { useEffect, useRef, useState } from "react";
import { api, auth, type AuthResponse } from "../lib/api";

interface Providers {
  google: { enabled: boolean; clientId?: string };
  facebook: { enabled: boolean; appId?: string };
  phone: { enabled: boolean; mocked: boolean };
}

/** โหลดสคริปต์ภายนอกครั้งเดียว แล้วจำไว้ว่าเคยโหลดแล้ว */
function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("โหลดสคริปต์ไม่สำเร็จ"));
    document.head.appendChild(el);
  });
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: { client_id: string; callback: (res: { credential: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
    FB?: {
      init: (options: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
      login: (
        cb: (res: { authResponse?: { accessToken: string } }) => void,
        options?: { scope: string }
      ) => void;
    };
  }
}

/**
 * เข้าสู่ระบบด้วย Google / Facebook
 * ถ้ามีบัญชีอยู่แล้วจะเข้าได้ทันที ถ้ายังไม่มีระบบจะสร้างบัญชีให้อัตโนมัติ
 */
export default function SocialLogin({ onSuccess }: { onSuccess: (result: AuthResponse) => void | Promise<void> }) {
  const [providers, setProviders] = useState<Providers | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const googleBox = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api<Providers>("/auth/providers")
      .then(setProviders)
      .catch(() => setProviders(null));
  }, []);

  /** ส่งโทเคนจากผู้ให้บริการไปให้ backend ตรวจ แล้วเข้าสู่ระบบ */
  async function signIn(provider: "GOOGLE" | "FACEBOOK", token: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await api<AuthResponse>("/auth/social", {
        method: "POST",
        body: JSON.stringify({ provider, token }),
      });
      auth.set(result.token, result.user);
      await onSuccess(result);
    } catch (err) {
      auth.clear();
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  // ปุ่ม Google อย่างเป็นทางการ (Google Identity Services)
  useEffect(() => {
    const clientId = providers?.google.clientId;
    if (!clientId || !googleBox.current) return;

    let cancelled = false;
    void loadScript("https://accounts.google.com/gsi/client")
      .then(() => {
        if (cancelled || !window.google || !googleBox.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (res) => void signIn("GOOGLE", res.credential),
        });
        window.google.accounts.id.renderButton(googleBox.current, {
          theme: "filled_black",
          size: "large",
          shape: "rectangular",
          text: "signin_with",
          locale: "th",
          width: 320,
        });
      })
      .catch(() => setError("โหลดปุ่ม Google ไม่สำเร็จ ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต"));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers?.google.clientId]);

  async function facebookLogin() {
    const appId = providers?.facebook.appId;
    if (!appId) return;
    setError(null);
    try {
      await loadScript("https://connect.facebook.net/en_US/sdk.js");
      window.FB?.init({ appId, cookie: true, xfbml: false, version: "v19.0" });
      window.FB?.login(
        (res) => {
          if (res.authResponse?.accessToken) void signIn("FACEBOOK", res.authResponse.accessToken);
          else setError("ยกเลิกการเข้าสู่ระบบด้วย Facebook");
        },
        { scope: "email" }
      );
    } catch {
      setError("โหลด Facebook SDK ไม่สำเร็จ");
    }
  }

  const googleOff = providers ? !providers.google.enabled : true;
  const facebookOff = providers ? !providers.facebook.enabled : true;
  const notSetUp = "ยังไม่ได้ตั้งค่าในไฟล์ .env ของ backend";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {error && (
        <div role="alert" className="alert alert--danger">
          <b style={{ color: "var(--danger-fg)" }}>!</b>
          <span>{error}</span>
        </div>
      )}

      {googleOff ? (
        <button type="button" className="btn btn--secondary btn--block is-soon" aria-disabled="true" title={notSetUp}>
          เข้าสู่ระบบด้วย Google
          <span className="soon-badge">ยังไม่ได้ตั้งค่า</span>
        </button>
      ) : (
        <div ref={googleBox} style={{ display: "flex", justifyContent: "center", minHeight: 44 }} />
      )}

      <button
        type="button"
        className={facebookOff ? "btn btn--secondary btn--block is-soon" : "btn btn--block"}
        aria-disabled={facebookOff || undefined}
        title={facebookOff ? notSetUp : undefined}
        disabled={busy}
        onClick={() => !facebookOff && void facebookLogin()}
        style={facebookOff ? undefined : { background: "#1877F2", color: "#fff" }}
      >
        เข้าสู่ระบบด้วย Facebook
        {facebookOff && <span className="soon-badge">ยังไม่ได้ตั้งค่า</span>}
      </button>
    </div>
  );
}
