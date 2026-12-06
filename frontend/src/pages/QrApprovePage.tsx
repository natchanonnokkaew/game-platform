import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import { api, auth } from "../lib/api";

interface ScanInfo {
  status: "PENDING" | "APPROVED" | "REJECTED" | "CONSUMED" | "EXPIRED";
  device: string | null;
  ipAddress: string | null;
  requestedAt: string;
  signedIn: boolean;
}

/** หน้าที่เปิดจากการสแกน QR บนมือถือ — ยืนยันว่าจะให้คอมเครื่องนั้นเข้าสู่ระบบไหม */
export default function QrApprovePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [info, setInfo] = useState<ScanInfo | null>(null);
  const [done, setDone] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ScanInfo>(`/qr/scan/${token}`)
      .then(setInfo)
      .catch((err) => setError(err instanceof Error ? err.message : "ไม่พบคำขอนี้"));
  }, [token]);

  async function act(kind: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      await api<{ message: string }>(`/qr/scan/${token}/${kind}`, { method: "POST" });
      setDone(kind === "approve" ? "approved" : "rejected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ทำรายการไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  const signedIn = Boolean(auth.token && auth.user);

  return (
    <AuthShell
      altPrompt=""
      altLabel="หน้าร้านค้า"
      altTo="/"
      heading="อนุมัติการเข้าสู่ระบบ"
      subheading="มีคอมพิวเตอร์เครื่องหนึ่งขอเข้าสู่ระบบด้วยบัญชีของคุณ"
    >
      {error && (
        <div role="alert" className="alert alert--danger">
          <b style={{ color: "var(--danger-fg)" }}>!</b>
          <span>{error}</span>
        </div>
      )}

      {done ? (
        <>
          <div role="status" className={done === "approved" ? "alert alert--ok" : "alert alert--warn"}>
            <span>
              {done === "approved"
                ? "อนุมัติแล้ว กลับไปดูที่หน้าจอคอมพิวเตอร์ได้เลย"
                : "ยกเลิกคำขอเรียบร้อย คอมเครื่องนั้นจะเข้าสู่ระบบไม่ได้"}
            </span>
          </div>
          <Link to="/" className="btn btn--secondary btn--block">
            กลับหน้าร้านค้า
          </Link>
        </>
      ) : !signedIn ? (
        <>
          <p style={{ margin: 0 }}>
            ต้องเข้าสู่ระบบบนมือถือเครื่องนี้ก่อน จึงจะอนุมัติให้คอมเข้าสู่ระบบได้
          </p>
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={() => navigate("/login", { state: { next: `/qr/${token}` } })}
          >
            เข้าสู่ระบบบนมือถือ
          </button>
        </>
      ) : info && info.status !== "PENDING" ? (
        <p style={{ margin: 0 }}>
          {info.status === "EXPIRED" ? "คำขอนี้หมดอายุแล้ว" : "คำขอนี้ถูกใช้หรือยกเลิกไปแล้ว"} กรุณาสร้าง QR ใหม่ที่หน้าจอคอมพิวเตอร์
        </p>
      ) : (
        <>
          <dl className="panel" style={{ margin: 0, padding: 14, display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 14px", fontSize: 14 }}>
            <dt className="muted">บัญชี</dt>
            <dd style={{ margin: 0 }}>{auth.user?.email}</dd>
            <dt className="muted">เครื่องที่ขอ</dt>
            <dd style={{ margin: 0, wordBreak: "break-word" }}>{info?.device ?? "ไม่ทราบ"}</dd>
            <dt className="muted">หมายเลข IP</dt>
            <dd style={{ margin: 0 }}>{info?.ipAddress ?? "ไม่ทราบ"}</dd>
          </dl>

          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            ถ้าไม่ใช่คุณเป็นคนสแกน ให้กดยกเลิก อย่ากดอนุมัติเด็ดขาด
          </p>

          <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
            <button type="button" className="btn btn--secondary" style={{ flex: 1 }} disabled={busy} onClick={() => void act("reject")}>
              ไม่ใช่ฉัน ยกเลิก
            </button>
            <button type="button" className="btn btn--primary" style={{ flex: 1 }} disabled={busy || !info} onClick={() => void act("approve")}>
              {busy ? "กำลังทำรายการ…" : "อนุมัติ"}
            </button>
          </div>
        </>
      )}
    </AuthShell>
  );
}
