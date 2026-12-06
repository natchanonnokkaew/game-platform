import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, auth, type AuthUser } from "../lib/api";
import { ThaiBrackets } from "./ThaiOrnaments";
import { useShop } from "../store/shop";

interface StartResponse {
  pollSecret: string;
  scanUrl: string;
  qrDataUrl: string | null;
  expiresInSeconds: number;
}

interface StatusResponse {
  status: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED" | "CONSUMED" | "NOT_FOUND";
  token?: string;
  user?: AuthUser;
}

/** เข้าสู่ระบบด้วย QR — สแกนด้วยมือถือที่ล็อกอินอยู่แล้ว แล้วกดอนุมัติ */
export default function QrLoginPanel() {
  const navigate = useNavigate();
  const shop = useShop();
  const [session, setSession] = useState<StartResponse | null>(null);
  const [state, setState] = useState<"loading" | "waiting" | "rejected" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const start = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const result = await api<StartResponse>("/qr/start", { method: "POST" });
      setSession(result);
      setState("waiting");
    } catch (err) {
      setError(err instanceof Error ? err.message : "สร้าง QR ไม่สำเร็จ");
      setState("error");
    }
  }, []);

  useEffect(() => {
    void start();
  }, [start]);

  // QR หมดอายุแล้วสร้างใหม่ให้เองเงียบ ๆ ผู้ใช้ไม่ต้องกดอะไร
  useEffect(() => {
    if (state !== "waiting" || !session) return;
    timer.current = window.setTimeout(() => void start(), session.expiresInSeconds * 1000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [state, session, start]);

  // ถามสถานะทุก 2 วินาที
  useEffect(() => {
    if (state !== "waiting" || !session) return;
    let stopped = false;

    const tick = async () => {
      try {
        const result = await api<StatusResponse>(`/qr/status/${session.pollSecret}`);
        if (stopped) return;
        if (result.status === "APPROVED" && result.token && result.user) {
          auth.set(result.token, result.user);
          await shop.refreshAccountData(true);
          navigate("/", { replace: true });
          return;
        }
        if (result.status === "REJECTED") setState("rejected");
        if (result.status === "EXPIRED" || result.status === "NOT_FOUND") void start();
      } catch {
        /* เน็ตสะดุดชั่วคราว รอบหน้าค่อยถามใหม่ */
      }
    };

    const id = window.setInterval(tick, 2000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [state, session, navigate, shop, start]);

  return (
    <div className="qr-panel">
      <h2 style={{ fontSize: 15, fontWeight: 600, color: "var(--text-muted)", letterSpacing: ".04em" }}>
        หรือสแกน QR ด้วยมือถือ
      </h2>

      <div className="qr-frame">
        <ThaiBrackets />
        {state === "waiting" && session?.qrDataUrl && <img src={session.qrDataUrl} alt="QR สำหรับเข้าสู่ระบบ" />}
        {state === "waiting" && !session?.qrDataUrl && (
          <p style={{ margin: 0, fontSize: 13, color: "#0a1324", textAlign: "center", padding: 12 }}>
            ยังไม่ได้ติดตั้งตัวสร้างภาพ QR
            <br />
            สั่ง <code>npm install qrcode</code> ในโฟลเดอร์ backend
          </p>
        )}
        {state === "loading" && <span className="qr-frame__note">กำลังสร้าง QR…</span>}
        {(state === "rejected" || state === "error") && (
          <span className="qr-frame__note">{state === "rejected" ? "คำขอถูกยกเลิก" : error}</span>
        )}
      </div>

      {state === "waiting" ? (
        <p className="muted" style={{ margin: 0, fontSize: 13, textAlign: "center" }}>
          เปิดกล้องมือถือสแกน แล้วกดอนุมัติในเว็บ
          <br />
          (ต้องล็อกอินบนมือถืออยู่แล้ว)
        </p>
      ) : (
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => void start()}>
          ลองใหม่อีกครั้ง
        </button>
      )}
    </div>
  );
}
