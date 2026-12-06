import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import { api } from "../lib/api";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!token) {
      setError("ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้อง กรุณาขอลิงก์ใหม่");
      return;
    }
    if (password.length < 8) {
      setError("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (password !== confirm) {
      setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
      return;
    }

    setBusy(true);
    try {
      await api<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ตั้งรหัสผ่านใหม่ไม่สำเร็จ กรุณาขอลิงก์ใหม่");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      altPrompt="จำรหัสผ่านได้แล้ว?"
      altLabel="เข้าสู่ระบบ"
      altTo="/login"
      heading="ตั้งรหัสผ่านใหม่"
      subheading="กำหนดรหัสผ่านใหม่สำหรับบัญชีของคุณ"
    >
      {done ? (
        <>
          <div role="status" className="alert alert--ok">
            ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่
          </div>
          <Link to="/login" className="btn btn--primary btn--block">ไปหน้าเข้าสู่ระบบ</Link>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          {!token && (
            <p role="alert" className="alert alert--danger" style={{ margin: 0 }}>
              ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้อง กรุณาขอลิงก์ใหม่จากหน้าลืมรหัสผ่าน
            </p>
          )}
          <div className="field">
            <label htmlFor="rp-password">รหัสผ่านใหม่</label>
            <input
              id="rp-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="rp-confirm">ยืนยันรหัสผ่านใหม่</label>
            <input
              id="rp-confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          {error && (
            <p role="alert" className="alert alert--danger" style={{ margin: 0 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--block" disabled={busy || !token}>
            {busy ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
