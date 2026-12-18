import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { LogoMark } from "../components/icons";
import ThaiPattern from "../components/ThaiPattern";
import { Field, Notice } from "../components/ui";
import { api, ApiError, type AuthUser } from "../lib/api";
import { useSession } from "../lib/session";

type AuthResult = { token: string; user: AuthUser };

/** ปลายทางหลังเข้าสู่ระบบตามบทบาท */
const homeFor = (role: AuthUser["role"]) => (role === "ADMIN" ? "/admin" : role === "DEVELOPER" ? "/developer" : "/");

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="app-shell">
      <ThaiPattern variant="full" />
      <div className="auth">
        <div className="card auth__card">
          <Link to="/" className="brand"><LogoMark /><span className="brand__name">HAFTSTAR GAME</span></Link>
          <h1 className="page-title">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

/* ---------------- เข้าสู่ระบบ ---------------- */

export function LoginPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api<AuthResult>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      signIn(res.token, res.user);
      navigate(params.get("next") || homeFor(res.user.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.data.code === "EMAIL_NOT_VERIFIED") {
        return navigate(`/verify-email?email=${encodeURIComponent(String(err.data.email ?? email))}`);
      }
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="เข้าสู่ระบบ">
      <form className="stack" onSubmit={submit}>
        <Field label="อีเมล"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="รหัสผ่าน"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Notice tone="danger">{error}</Notice>}
        <button className="btn btn--primary btn--block" disabled={busy}>{busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}</button>
        <div className="row row--between small">
          <Link to="/forgot-password">ลืมรหัสผ่าน?</Link>
          <span>ยังไม่มีบัญชี? <Link to="/register">สมัครสมาชิก</Link></span>
        </div>
      </form>
    </AuthCard>
  );
}

/* ---------------- สมัครสมาชิก ---------------- */

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: "", email: "", password: "", role: "PLAYER" as "PLAYER" | "DEVELOPER", studioName: "" });
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api<{ email: string }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ ...form, studioName: form.role === "DEVELOPER" ? form.studioName : undefined, acceptTerms: accept }),
      });
      navigate(`/verify-email?email=${encodeURIComponent(res.email)}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="สมัครสมาชิก">
      <form className="stack" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={`tab ${form.role === "PLAYER" ? "is-active" : ""}`} onClick={() => set("role", "PLAYER")}>ผู้เล่น</button>
          <button type="button" className={`tab ${form.role === "DEVELOPER" ? "is-active" : ""}`} onClick={() => set("role", "DEVELOPER")}>ผู้พัฒนาเกม</button>
        </div>
        <Field label="ชื่อที่แสดง"><input className="input" required value={form.displayName} onChange={(e) => set("displayName", e.target.value)} /></Field>
        {form.role === "DEVELOPER" && (
          <Field label="ชื่อสตูดิโอ" hint="บัญชีผู้พัฒนาต้องรอผู้ดูแลระบบอนุมัติก่อนอัปโหลดเกม">
            <input className="input" required value={form.studioName} onChange={(e) => set("studioName", e.target.value)} />
          </Field>
        )}
        <Field label="อีเมล" hint="ระบบจะส่งรหัสยืนยัน 6 หลักไปที่อีเมลนี้"><input className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="รหัสผ่าน" hint="อย่างน้อย 8 ตัวอักษร"><input className="input" type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={(e) => set("password", e.target.value)} /></Field>
        <label className="check">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>ฉันอ่านและยอมรับ <Link to="/terms" target="_blank">ข้อกำหนดการใช้งานและลิขสิทธิ์</Link></span>
        </label>
        {error && <Notice tone="danger">{error}</Notice>}
        <button className="btn btn--primary btn--block" disabled={busy || !accept}>{busy ? "กำลังสมัคร…" : "สมัครสมาชิก"}</button>
        <p className="small center">มีบัญชีแล้ว? <Link to="/login">เข้าสู่ระบบ</Link></p>
      </form>
    </AuthCard>
  );
}

/* ---------------- ยืนยันอีเมล ---------------- */

export function VerifyEmailPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const email = new URLSearchParams(useLocation().search).get("email") ?? "";
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await api<AuthResult>("/auth/verify-email", { method: "POST", body: JSON.stringify({ email, code }) });
      signIn(res.token, res.user);
      navigate(homeFor(res.user.role), { replace: true });
    } catch (err) {
      setMessage({ tone: "danger", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setMessage(null);
    try {
      const res = await api<{ message: string }>("/auth/resend-code", { method: "POST", body: JSON.stringify({ email }) });
      setMessage({ tone: "ok", text: res.message });
    } catch (err) {
      setMessage({ tone: "danger", text: (err as Error).message });
    }
  }

  return (
    <AuthCard title="ยืนยันอีเมล">
      <form className="stack" onSubmit={submit}>
        <p className="muted">กรอกรหัส 6 หลักที่ส่งไปที่ <strong>{email || "อีเมลของคุณ"}</strong> (อายุ 15 นาที)</p>
        <input className="input input--code mono" inputMode="numeric" maxLength={6} autoFocus required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-label="รหัสยืนยัน 6 หลัก" />
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <button className="btn btn--primary btn--block" disabled={busy || code.length !== 6}>ยืนยัน</button>
        <button type="button" className="link small" onClick={resend}>ไม่ได้รับรหัส? ขอรหัสใหม่</button>
        <p className="muted small">ตอนพัฒนาที่ยังไม่ได้ตั้งค่า SMTP รหัสจะแสดงในหน้าต่าง terminal ของ backend</p>
      </form>
    </AuthCard>
  );
}

/* ---------------- ลืมรหัสผ่าน: ขอรหัส → ตั้งรหัสผ่านใหม่ ---------------- */

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await api<{ message: string }>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setMessage({ tone: "ok", text: res.message });
      setStep(2);
    } catch (err) {
      setMessage({ tone: "danger", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/auth/reset-password", { method: "POST", body: JSON.stringify({ email, code, password }) });
      navigate("/login", { replace: true });
    } catch (err) {
      setMessage({ tone: "danger", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="ลืมรหัสผ่าน">
      {step === 1 ? (
        <form className="stack" onSubmit={requestCode}>
          <Field label="อีเมลที่ใช้สมัคร"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          <button className="btn btn--primary btn--block" disabled={busy}>ส่งรหัสตั้งรหัสผ่านใหม่</button>
        </form>
      ) : (
        <form className="stack" onSubmit={reset}>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          <Field label="รหัส 6 หลักจากอีเมล"><input className="input mono" inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="รหัสผ่านใหม่" hint="อย่างน้อย 8 ตัวอักษร"><input className="input" type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <button className="btn btn--primary btn--block" disabled={busy}>ตั้งรหัสผ่านใหม่</button>
          <button type="button" className="link small" onClick={() => setStep(1)}>เปลี่ยนอีเมล / ขอรหัสใหม่</button>
        </form>
      )}
      <p className="small center"><Link to="/login">กลับไปเข้าสู่ระบบ</Link></p>
    </AuthCard>
  );
}
