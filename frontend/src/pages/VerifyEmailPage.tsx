import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import CodeInput from "../components/CodeInput";
import { api, auth, type AuthResponse } from "../lib/api";
import { useShop } from "../store/shop";

/** ยืนยันอีเมลหลังสมัครสมาชิก — ต้องกรอกรหัส 6 หลักที่ส่งไปทางอีเมลก่อนจึงใช้งานบัญชีได้ */
export default function VerifyEmailPage() {
  const location = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const shop = useShop();

  const stateEmail = (location.state as { email?: string; notice?: string } | null) ?? {};
  const email = (stateEmail.email ?? params.get("email") ?? "").trim();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(stateEmail.notice ?? null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function submit(value: string) {
    if (busy) return;
    setError(null);
    if (value.length !== 6) return setError("กรุณากรอกรหัสยืนยันให้ครบ 6 หลัก");

    setBusy(true);
    try {
      const result = await api<AuthResponse>("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ email, code: value }),
      });
      auth.set(result.token, result.user);
      setSuccess(result.message ?? "ยืนยันอีเมลเรียบร้อย");
      // โหลดข้อมูลบัญชีไว้เบื้องหลังระหว่างแสดงหน้าสำเร็จ
      await shop.refreshAccountData(true);
      // หน่วงไว้ครู่หนึ่งให้ผู้ใช้เห็นว่ายืนยันผ่านแล้ว ก่อนพาเข้าแอป
      setTimeout(() => navigate("/", { replace: true }), 2000);
      return;
    } catch (err) {
      setCode("");
      setError(err instanceof Error ? err.message : "ยืนยันไม่สำเร็จ กรุณาลองใหม่");
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await api<{ message: string }>("/auth/resend-code", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setNotice(result.message);
      setCooldown(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ขอรหัสใหม่ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      altPrompt="ยืนยันแล้ว?"
      altLabel="เข้าสู่ระบบ"
      altTo="/login"
      heading="อีกขั้นเดียวก็เสร็จ"
      subheading="เรายืนยันว่าอีเมลเป็นของคุณจริง ด้วยรหัส 6 หลักที่ส่งไปในกล่องจดหมาย"
      aside={
        <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          {[
            "รหัสมีอายุ 15 นาที และใช้ได้ครั้งเดียว",
            "ถ้าไม่เจออีเมล ลองดูในโฟลเดอร์ Junk หรือ Spam",
            "กรอกผิดได้ไม่เกิน 5 ครั้ง จากนั้นต้องขอรหัสใหม่",
            "บัญชีจะยังเข้าสู่ระบบไม่ได้จนกว่าจะยืนยันอีเมล",
          ].map((t) => (
            <li key={t} className="row" style={{ gap: 12, flexWrap: "nowrap", alignItems: "flex-start" }}>
              <span style={{ color: "var(--accent)", flex: "none" }}>✦</span>
              <span className="dim">{t}</span>
            </li>
          ))}
        </ul>
      }
    >
      <div>
        <h1 style={{ fontSize: 34, fontWeight: 700 }}>ยืนยันอีเมล</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>
          {email ? (
            <>
              กรอกรหัส 6 หลักที่ส่งไปที่ <b style={{ color: "var(--text)" }}>{email}</b>
            </>
          ) : (
            "ไม่พบอีเมลที่ต้องยืนยัน กรุณาสมัครสมาชิกใหม่อีกครั้ง"
          )}
        </p>
      </div>

      {error && (
        <div role="alert" className="alert alert--danger">
          <b style={{ color: "var(--danger-fg)" }}>!</b>
          <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <div role="status" className="alert alert--ok">
          <span>{notice}</span>
        </div>
      )}

      {success ? (
        <div className="verify-done" role="status">
          <span className="success-badge" aria-hidden="true">
            ✓
          </span>
          <h2 style={{ fontSize: 22, fontWeight: 600 }}>{success}</h2>
          <p className="muted" style={{ margin: 0 }}>
            กำลังพาไปหน้าร้านค้า…
          </p>
          <span className="verify-done__bar" aria-hidden="true">
            <span />
          </span>
        </div>
      ) : email ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void submit(code);
          }}
          style={{ gap: 18 }}
        >
          <CodeInput value={code} onChange={setCode} onComplete={(c) => void submit(c)} disabled={busy} invalid={!!error} />

          <button type="submit" className="btn btn--primary btn--block" disabled={busy || code.length !== 6}>
            {busy ? "กำลังตรวจสอบ…" : "ยืนยันอีเมล"}
          </button>

          <div className="row row--between" style={{ gap: 12 }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void resend()}
              disabled={busy || cooldown > 0}
            >
              {cooldown > 0 ? `ขอรหัสใหม่ได้ในอีก ${cooldown} วินาที` : "ส่งรหัสอีกครั้ง"}
            </button>
            <Link to="/register" className="muted" style={{ fontSize: 14 }}>
              ใช้อีเมลอื่นแทน
            </Link>
          </div>
        </form>
      ) : (
        <Link to="/register" className="btn btn--primary btn--block">
          ไปหน้าสมัครสมาชิก
        </Link>
      )}
    </AuthShell>
  );
}
