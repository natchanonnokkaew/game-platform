import { useState, type FormEvent } from "react";
import CodeInput from "./CodeInput";
import { api, auth, type AuthResponse } from "../lib/api";

interface SendResult {
  maskedPhone: string;
  message: string;
  mocked: boolean;
  mockCode?: string;
}

/** เข้าสู่ระบบด้วยเบอร์โทรศัพท์ที่ยืนยันไว้กับบัญชีแล้ว */
export default function PhoneLogin({ onSuccess }: { onSuccess: (result: AuthResponse) => void | Promise<void> }) {
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<SendResult | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await api<SendResult>("/auth/phone-login/send-code", {
        method: "POST",
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setSent(result);
      setCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งรหัสไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value: string) {
    if (busy) return;
    if (value.length !== 6) return setError("กรุณากรอกรหัสให้ครบ 6 หลัก");
    setError(null);
    setBusy(true);
    try {
      const result = await api<AuthResponse>("/auth/phone-login/verify", {
        method: "POST",
        body: JSON.stringify({ phone: phone.trim(), code: value }),
      });
      auth.set(result.token, result.user);
      await onSuccess(result);
    } catch (err) {
      setCode("");
      setError(err instanceof Error ? err.message : "ยืนยันไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {error && (
        <div role="alert" className="alert alert--danger">
          <b style={{ color: "var(--danger-fg)" }}>!</b>
          <span>{error}</span>
        </div>
      )}

      {sent ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void verify(code);
          }}
          style={{ gap: 14 }}
        >
          <p style={{ margin: 0, fontSize: 15 }}>
            กรอกรหัสที่ส่งไปที่ <b>{sent.maskedPhone}</b>
          </p>

          {sent.mockCode && (
            <div className="alert alert--warn" role="note">
              <span>
                โหมดจำลอง (ยังไม่ได้ต่อ SMS จริง) รหัสของคุณคือ{" "}
                <b className="mono" style={{ fontSize: 18, letterSpacing: 2 }}>
                  {sent.mockCode}
                </b>
              </span>
            </div>
          )}

          <CodeInput value={code} onChange={setCode} onComplete={(c) => void verify(c)} disabled={busy} invalid={!!error} />

          <div className="row" style={{ gap: 10 }}>
            <button type="submit" className="btn btn--primary" disabled={busy || code.length !== 6}>
              {busy ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}
            </button>
            <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => setSent(null)}>
              เปลี่ยนเบอร์
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={sendCode} style={{ gap: 14 }}>
          <div className="field">
            <label htmlFor="phone-login">เบอร์โทรศัพท์</label>
            <input
              id="phone-login"
              type="tel"
              autoComplete="tel"
              placeholder="0812345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <span className="field__hint">ใช้ได้กับเบอร์ที่ยืนยันไว้ในหน้าตั้งค่าบัญชีแล้วเท่านั้น</span>
          </div>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy || !phone.trim()}>
            {busy ? "กำลังส่งรหัส…" : "ส่งรหัส OTP"}
          </button>
        </form>
      )}
    </div>
  );
}
