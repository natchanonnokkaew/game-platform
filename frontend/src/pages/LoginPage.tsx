import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import QrLoginPanel from "../components/QrLoginPanel";
import SocialLogin from "../components/SocialLogin";
import PhoneLogin from "../components/PhoneLogin";
import { LockIcon } from "../components/icons";
import { ApiError, api, auth, type AuthResponse } from "../lib/api";
import { useShop } from "../store/shop";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"password" | "phone">("password");
  const navigate = useNavigate();
  const shop = useShop();

  /** ใช้ร่วมกันทุกช่องทาง — โหลดข้อมูลบัญชีแล้วไปหน้าร้านค้า */
  async function afterSignIn() {
    await shop.refreshAccountData(true);
    navigate("/");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError("กรุณากรอกอีเมลหรือชื่อผู้ใช้ และรหัสผ่าน");
      return;
    }

    setBusy(true);
    try {
      const result = await api<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: identifier.trim(), password }),
      });
      auth.set(result.token, result.user, remember);
      await afterSignIn();
    } catch (err) {
      auth.clear();
      // ยังไม่ได้ยืนยันอีเมล — พาไปหน้ากรอกรหัสยืนยันต่อได้เลย
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        navigate("/verify-email", {
          state: { email: String(err.data.email ?? identifier.trim()), notice: err.message },
        });
        return;
      }
      setError(err instanceof Error ? err.message : "อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      altPrompt="ยังไม่มีบัญชี?"
      altLabel="สมัครสมาชิก"
      altTo="/register"
      wide
      heading="เข้าสู่ระบบ"
      subheading="เข้าสู่ระบบเพื่อดาวน์โหลดเกมในคลัง และรับ License Key"
    >
      <div className="auth-split">
        <div className="auth-split__col">
      {error && (
        <div role="alert" className="alert alert--danger">
          <b style={{ color: "var(--danger-fg)" }}>!</b>
          <span>{error}</span>
        </div>
      )}

          <div className="row" role="tablist" aria-label="วิธีเข้าสู่ระบบ" style={{ gap: 8 }}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "password"}
              className={mode === "password" ? "chip is-active" : "chip"}
              onClick={() => setMode("password")}
            >
              อีเมลและรหัสผ่าน
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "phone"}
              className={mode === "phone" ? "chip is-active" : "chip"}
              onClick={() => setMode("phone")}
            >
              เบอร์โทรศัพท์
            </button>
          </div>

          {mode === "phone" ? (
            <PhoneLogin onSuccess={afterSignIn} />
          ) : (
      <form onSubmit={handleSubmit} style={{ gap: 18 }}>
        <div className="field">
          <label htmlFor="login-id">อีเมล</label>
          <input
            id="login-id"
            type="text"
            autoComplete="username"
            placeholder="natchanon@example.com"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="login-password">รหัสผ่าน</label>
          <div style={{ position: "relative" }}>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: 72 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              style={{
                position: "absolute",
                right: 8,
                top: 7,
                height: 34,
                padding: "0 10px",
                border: "none",
                background: "transparent",
                color: "var(--accent)",
                font: "inherit",
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              {showPassword ? "ซ่อน" : "แสดง"}
            </button>
          </div>
        </div>

        <div className="row row--between">
          <label className="radio-row">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            จดจำฉันไว้ 7 วัน
          </label>
          <Link to="/forgot-password" style={{ fontSize: 15 }}>
            ลืมรหัสผ่าน?
          </Link>
        </div>

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </button>
      </form>

          )}

      <div className="auth__divider">หรือ</div>

      <SocialLogin onSuccess={afterSignIn} />

      <Link to="/" className="btn btn--secondary btn--block">
        เข้าชมแบบผู้เยี่ยมชม
      </Link>

      <p className="muted" style={{ margin: 0, textAlign: "center", fontSize: 15 }}>
        ยังไม่มีบัญชี? <Link to="/register">สมัครสมาชิก</Link>
      </p>

      <p className="muted" style={{ margin: 0, fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
        <LockIcon />
        เชื่อมต่อผ่าน HTTPS · รหัสผ่านถูกเข้ารหัสด้วย bcrypt
      </p>
        </div>

        <div className="auth-split__sep" aria-hidden="true" />

        <div className="auth-split__col auth-split__col--qr">
          <QrLoginPanel />
        </div>
      </div>
    </AuthShell>
  );
}
