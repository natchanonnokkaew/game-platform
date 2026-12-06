import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import CodeInput from "../components/CodeInput";
import { api, auth, type AuthResponse, type AuthUser, type PendingVerification } from "../lib/api";
import { ChartIcon, ChatIcon, LockIcon, ReceiptIcon, ShieldIcon, StarIcon } from "../components/icons";
import { SOON } from "../lib/soon";

/** เมนูตั้งค่า — ตอนนี้เปิดใช้เฉพาะความปลอดภัย ที่เหลือรอเวอร์ชันถัดไป */
const MENU = [
  { id: "security", label: "บัญชีและความปลอดภัย", desc: "รหัสผ่าน อีเมล เบอร์โทร", icon: <LockIcon size={18} /> },
  { id: "theme", label: "ธีมและการแสดงผล", desc: "สีพื้นหลัง โหมดมืด/สว่าง", icon: <StarIcon size={18} />, soon: true },
  { id: "language", label: "ภาษา", desc: "ไทย / English", icon: <ChatIcon size={18} />, soon: true },
  { id: "notify", label: "การแจ้งเตือน", desc: "อีเมลและการแจ้งเตือนในเว็บ", icon: <ChartIcon size={18} />, soon: true },
  { id: "privacy", label: "ความเป็นส่วนตัว", desc: "ข้อมูลส่วนตัวและการมองเห็น", icon: <ShieldIcon size={18} />, soon: true },
  { id: "billing", label: "การชำระเงิน", desc: "ช่องทางจ่ายเงินและใบเสร็จ", icon: <ReceiptIcon size={18} />, soon: true },
];

/** ตั้งค่าความปลอดภัยของบัญชี — เปลี่ยนรหัสผ่าน และเปลี่ยนอีเมล (ต้องยืนยันอีเมลใหม่ด้วยรหัส) */
export default function AccountSecurityPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(auth.user);

  useEffect(() => {
    if (!auth.token) navigate("/login", { replace: true });
  }, [navigate]);

  /* ---------- เปลี่ยนรหัสผ่าน ---------- */
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwDone, setPwDone] = useState<string | null>(null);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwDone(null);

    if (newPassword.length < 8) return setPwError("รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร");
    if (newPassword !== confirmPassword) return setPwError("รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน");

    setPwBusy(true);
    try {
      const result = await api<{ message: string }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwDone(result.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "เปลี่ยนรหัสผ่านไม่สำเร็จ");
    } finally {
      setPwBusy(false);
    }
  }

  /* ---------- ยืนยันเบอร์โทรศัพท์ ---------- */
  const [phone, setPhone] = useState("");
  const [savedPhone, setSavedPhone] = useState<{ phone: string | null; verified: boolean }>({
    phone: null,
    verified: false,
  });
  const [otpSent, setOtpSent] = useState<{ masked: string; mockCode?: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneNotice, setPhoneNotice] = useState<string | null>(null);

  // ดึงสถานะเบอร์ปัจจุบันจากเซิร์ฟเวอร์
  useEffect(() => {
    if (!auth.token) return;
    api<{ phone: string | null; phoneVerifiedAt: string | null }>("/auth/me")
      .then((me) => {
        setSavedPhone({ phone: me.phone, verified: Boolean(me.phoneVerifiedAt) });
        if (me.phone && !me.phoneVerifiedAt) setPhone(me.phone);
      })
      .catch(() => undefined);
  }, []);

  async function sendOtp(e: FormEvent) {
    e.preventDefault();
    setPhoneError(null);
    setPhoneNotice(null);
    setPhoneBusy(true);
    try {
      const result = await api<{
        maskedPhone: string;
        message: string;
        mockCode?: string;
      }>("/phone/send-code", { method: "POST", body: JSON.stringify({ phone: phone.trim() }) });
      setOtpSent({ masked: result.maskedPhone, mockCode: result.mockCode });
      setPhoneNotice(result.message);
      setOtp("");
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : "ส่งรหัสไม่สำเร็จ");
    } finally {
      setPhoneBusy(false);
    }
  }

  async function verifyOtp(value: string) {
    if (phoneBusy) return;
    setPhoneError(null);
    if (value.length !== 6) return setPhoneError("กรุณากรอกรหัสให้ครบ 6 หลัก");
    setPhoneBusy(true);
    try {
      const result = await api<{ phone: string; maskedPhone: string; message: string }>("/phone/verify", {
        method: "POST",
        body: JSON.stringify({ code: value }),
      });
      setSavedPhone({ phone: result.phone, verified: true });
      setOtpSent(null);
      setOtp("");
      setPhoneNotice(result.message);
    } catch (err) {
      setOtp("");
      setPhoneError(err instanceof Error ? err.message : "ยืนยันไม่สำเร็จ");
    } finally {
      setPhoneBusy(false);
    }
  }

  async function removePhone() {
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const result = await api<{ message: string }>("/phone", { method: "DELETE" });
      setSavedPhone({ phone: null, verified: false });
      setPhone("");
      setOtpSent(null);
      setPhoneNotice(result.message);
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : "นำเบอร์ออกไม่สำเร็จ");
    } finally {
      setPhoneBusy(false);
    }
  }

  /* ---------- เปลี่ยนอีเมล ---------- */
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [mailBusy, setMailBusy] = useState(false);
  const [mailError, setMailError] = useState<string | null>(null);
  const [mailNotice, setMailNotice] = useState<string | null>(null);

  async function requestEmailChange(e: FormEvent) {
    e.preventDefault();
    setMailError(null);
    setMailNotice(null);
    setMailBusy(true);
    try {
      const result = await api<PendingVerification>("/auth/change-email", {
        method: "POST",
        body: JSON.stringify({ newEmail: newEmail.trim(), password: emailPassword }),
      });
      setPendingEmail(result.email);
      setMailNotice(result.message);
      setEmailPassword("");
      setCode("");
    } catch (err) {
      setMailError(err instanceof Error ? err.message : "ขอเปลี่ยนอีเมลไม่สำเร็จ");
    } finally {
      setMailBusy(false);
    }
  }

  async function confirmEmailChange(value: string) {
    if (mailBusy) return;
    setMailError(null);
    if (value.length !== 6) return setMailError("กรุณากรอกรหัสยืนยันให้ครบ 6 หลัก");

    setMailBusy(true);
    try {
      const result = await api<AuthResponse>("/auth/change-email/verify", {
        method: "POST",
        body: JSON.stringify({ code: value }),
      });
      // อีเมลเปลี่ยนแล้ว token เดิมยังใช้ได้ แต่เก็บอันใหม่ไว้พร้อมข้อมูลผู้ใช้ที่อัปเดต
      auth.set(result.token, result.user);
      setUser(result.user);
      setPendingEmail(null);
      setNewEmail("");
      setCode("");
      setMailNotice(result.message ?? "เปลี่ยนอีเมลเรียบร้อยแล้ว");
    } catch (err) {
      setCode("");
      setMailError(err instanceof Error ? err.message : "ยืนยันรหัสไม่สำเร็จ");
    } finally {
      setMailBusy(false);
    }
  }

  return (
    <>
      <div>
        <h1 className="page-title">ตั้งค่า</h1>
        <p className="muted" style={{ margin: 0 }}>
          บัญชีปัจจุบัน: <b style={{ color: "var(--text)" }}>{user?.email ?? "—"}</b>
          {user?.displayName ? ` · ${user.displayName}` : ""}
        </p>
      </div>

      <div className="settings">
        <nav className="settings__nav" aria-label="หมวดการตั้งค่า">
          {MENU.map((item) =>
            item.soon ? (
              <span key={item.id} className="settings__item is-soon" aria-disabled="true" title={SOON}>
                <span className="settings__icon">{item.icon}</span>
                <span className="settings__text">
                  <b>
                    {item.label} <span className="soon-badge">เร็ว ๆ นี้</span>
                  </b>
                  <span className="muted">{item.desc}</span>
                </span>
              </span>
            ) : (
              <span key={item.id} className="settings__item is-active" aria-current="page">
                <span className="settings__icon">{item.icon}</span>
                <span className="settings__text">
                  <b>{item.label}</b>
                  <span className="muted">{item.desc}</span>
                </span>
              </span>
            )
          )}
        </nav>

        <div className="settings__body">
        {/* ---------- เปลี่ยนรหัสผ่าน ---------- */}
        <section
          className="card card--pad"
          aria-labelledby="pw-title"
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div>
            <h2 id="pw-title" style={{ fontSize: 20, fontWeight: 600 }}>
              เปลี่ยนรหัสผ่าน
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              ต้องกรอกรหัสผ่านปัจจุบันเพื่อยืนยันว่าเป็นเจ้าของบัญชี
            </p>
          </div>

          {pwError && (
            <div role="alert" className="alert alert--danger">
              <b style={{ color: "var(--danger-fg)" }}>!</b>
              <span>{pwError}</span>
            </div>
          )}
          {pwDone && (
            <div role="status" className="alert alert--ok">
              <span>{pwDone}</span>
            </div>
          )}

          <form onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="cur-pw">รหัสผ่านปัจจุบัน</label>
              <input
                id="cur-pw"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="new-pw">รหัสผ่านใหม่</label>
              <input
                id="new-pw"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <span className="field__hint">อย่างน้อย 8 ตัวอักษร และต้องไม่ซ้ำกับรหัสผ่านเดิม</span>
            </div>
            <div className="field">
              <label htmlFor="confirm-pw">ยืนยันรหัสผ่านใหม่</label>
              <input
                id="confirm-pw"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="btn btn--primary"
              style={{ alignSelf: "flex-start" }}
              disabled={pwBusy || !currentPassword || !newPassword}
            >
              {pwBusy ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่"}
            </button>
          </form>

          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            จำรหัสผ่านเดิมไม่ได้? <Link to="/forgot-password">ขอลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล</Link>
          </p>
        </section>

        {/* ---------- เปลี่ยนอีเมล ---------- */}
        <section
          className="card card--pad"
          aria-labelledby="mail-title"
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div>
            <h2 id="mail-title" style={{ fontSize: 20, fontWeight: 600 }}>
              เปลี่ยนอีเมล
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              ระบบจะส่งรหัส 6 หลักไปที่อีเมลใหม่ อีเมลจะเปลี่ยนก็ต่อเมื่อยืนยันรหัสสำเร็จเท่านั้น
            </p>
          </div>

          {mailError && (
            <div role="alert" className="alert alert--danger">
              <b style={{ color: "var(--danger-fg)" }}>!</b>
              <span>{mailError}</span>
            </div>
          )}
          {mailNotice && !mailError && (
            <div role="status" className="alert alert--ok">
              <span>{mailNotice}</span>
            </div>
          )}

          {pendingEmail ? (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void confirmEmailChange(code);
              }}
            >
              <p style={{ margin: 0, fontSize: 15 }}>
                กรอกรหัสที่ส่งไปที่ <b>{pendingEmail}</b>
              </p>
              <CodeInput
                value={code}
                onChange={setCode}
                onComplete={(c) => void confirmEmailChange(c)}
                disabled={mailBusy}
                invalid={!!mailError}
              />
              <div className="row" style={{ gap: 10 }}>
                <button type="submit" className="btn btn--primary" disabled={mailBusy || code.length !== 6}>
                  {mailBusy ? "กำลังตรวจสอบ…" : "ยืนยันเปลี่ยนอีเมล"}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={mailBusy}
                  onClick={() => {
                    setPendingEmail(null);
                    setCode("");
                    setMailNotice(null);
                  }}
                >
                  ยกเลิก
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={requestEmailChange}>
              <div className="field">
                <label htmlFor="new-email">อีเมลใหม่</label>
                <input
                  id="new-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@gmail.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                <span className="field__hint">ต้องเป็นอีเมลที่เปิดอ่านได้จริง ระบบไม่รับอีเมลชั่วคราว</span>
              </div>
              <div className="field">
                <label htmlFor="mail-pw">รหัสผ่านปัจจุบัน</label>
                <input
                  id="mail-pw"
                  type="password"
                  autoComplete="current-password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn btn--primary"
                style={{ alignSelf: "flex-start" }}
                disabled={mailBusy || !newEmail.trim() || !emailPassword}
              >
                {mailBusy ? "กำลังส่งรหัส…" : "ส่งรหัสยืนยันไปที่อีเมลใหม่"}
              </button>
            </form>
          )}
        </section>

        {/* ---------- ยืนยันเบอร์โทรศัพท์ ---------- */}
        <section
          className="card card--pad"
          aria-labelledby="phone-title"
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div>
            <h2 id="phone-title" style={{ fontSize: 20, fontWeight: 600 }}>
              ยืนยันเบอร์โทรศัพท์
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              เพิ่มความมั่นใจว่าบัญชีนี้เป็นของคนจริง ใช้เบอร์ไทยรูปแบบ 0812345678
            </p>
          </div>

          <div className="row" style={{ gap: 10 }}>
            <span className={savedPhone.verified ? "pill pill--ok" : "pill pill--warn"}>
              {savedPhone.verified ? "ยืนยันแล้ว" : savedPhone.phone ? "ยังไม่ยืนยัน" : "ยังไม่ได้ผูกเบอร์"}
            </span>
            {savedPhone.phone && <span className="mono">{savedPhone.phone}</span>}
          </div>

          {phoneError && (
            <div role="alert" className="alert alert--danger">
              <b style={{ color: "var(--danger-fg)" }}>!</b>
              <span>{phoneError}</span>
            </div>
          )}
          {phoneNotice && !phoneError && (
            <div role="status" className="alert alert--ok">
              <span>{phoneNotice}</span>
            </div>
          )}

          {otpSent ? (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void verifyOtp(otp);
              }}
            >
              <p style={{ margin: 0, fontSize: 15 }}>
                กรอกรหัสที่ส่งไปที่ <b>{otpSent.masked}</b>
              </p>

              {otpSent.mockCode && (
                <div className="alert alert--warn" role="note">
                  <span>
                    โหมดจำลอง (ยังไม่ได้ต่อผู้ให้บริการ SMS จริง) รหัสของคุณคือ{" "}
                    <b className="mono" style={{ fontSize: 18, letterSpacing: 2 }}>
                      {otpSent.mockCode}
                    </b>
                  </span>
                </div>
              )}

              <CodeInput value={otp} onChange={setOtp} onComplete={(c) => void verifyOtp(c)} disabled={phoneBusy} invalid={!!phoneError} />

              <div className="row" style={{ gap: 10 }}>
                <button type="submit" className="btn btn--primary" disabled={phoneBusy || otp.length !== 6}>
                  {phoneBusy ? "กำลังตรวจสอบ…" : "ยืนยันเบอร์"}
                </button>
                <button type="button" className="btn btn--secondary" disabled={phoneBusy} onClick={() => setOtpSent(null)}>
                  ยกเลิก
                </button>
              </div>
            </form>
          ) : savedPhone.verified ? (
            <button type="button" className="btn btn--secondary" style={{ alignSelf: "flex-start" }} disabled={phoneBusy} onClick={() => void removePhone()}>
              นำเบอร์นี้ออกจากบัญชี
            </button>
          ) : (
            <form onSubmit={sendOtp}>
              <div className="field">
                <label htmlFor="phone-input">เบอร์โทรศัพท์</label>
                <input
                  id="phone-input"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0812345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn--primary" style={{ alignSelf: "flex-start" }} disabled={phoneBusy || !phone.trim()}>
                {phoneBusy ? "กำลังส่งรหัส…" : "ส่งรหัส OTP"}
              </button>
            </form>
          )}
        </section>
        </div>
      </div>
    </>
  );
}
