import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field, Notice } from "../components/ui";
import { api, type Order } from "../lib/api";
import { baht } from "../lib/format";
import { useSession } from "../lib/session";

interface Cart {
  items: Array<{ game: { id: string; title: string; price: string } }>;
  total: string;
}

/** QR ลายจำลอง (ไม่ใช่ QR รับเงินจริง) */
function MockQr({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    let h = 0;
    for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return Array.from({ length: 21 * 21 }, (_, i) => {
      h = (h * 1103515245 + 12345) >>> 0;
      const x = i % 21, y = Math.floor(i / 21);
      const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
      if (finder) {
        const fx = x > 13 ? x - 14 : x, fy = y > 13 ? y - 14 : y;
        return fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx > 1 && fx < 5 && fy > 1 && fy < 5);
      }
      return (h >> 16) % 2 === 0;
    });
  }, [seed]);
  return (
    <svg viewBox="-2 -2 25 25" width="180" height="180" className="qr" role="img" aria-label="QR จำลอง">
      <rect x="-2" y="-2" width="25" height="25" fill="#fff" />
      {cells.map((on, i) => on && <rect key={i} x={i % 21} y={Math.floor(i / 21)} width="1" height="1" fill="#0a1324" />)}
    </svg>
  );
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [cart, setCart] = useState<Cart | null>(null);
  const [method, setMethod] = useState<"CARD" | "QR">("CARD");
  const [card, setCard] = useState({ number: "4242 4242 4242 4242", expiry: "12/30", cvv: "123", name: "TEST USER" });
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Cart>("/cart").then(setCart).catch((e: Error) => setError(e.message));
  }, []);

  async function pay(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // หน่วงเวลาเล็กน้อยให้เหมือนกำลังติดต่อธนาคาร (จำลอง)
      await new Promise((r) => setTimeout(r, 700));
      const order = await api<Order>("/orders/checkout", {
        method: "POST",
        body: JSON.stringify(method === "CARD" ? { method, acceptTerms: accept, card } : { method, acceptTerms: accept }),
      });
      await refresh();
      navigate("/checkout/success", { state: order, replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!cart) return error ? <Notice tone="danger">{error}</Notice> : <p className="muted">กำลังโหลด…</p>;
  if (cart.items.length === 0) return <Notice>ตะกร้าว่าง <Link to="/">กลับไปเลือกเกม</Link></Notice>;

  return (
    <form className="two-col" onSubmit={pay}>
      <div className="stack">
        <h1 className="page-title">ชำระเงิน</h1>
        <Notice tone="warn">ระบบชำระเงินจำลองสำหรับทดสอบเท่านั้น ไม่มีการตัดเงินจริง และระบบไม่บันทึกเลขบัตรลงฐานข้อมูล</Notice>

        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={method === "CARD"} className={`tab ${method === "CARD" ? "is-active" : ""}`} onClick={() => setMethod("CARD")}>บัตรเครดิต/เดบิต (จำลอง)</button>
          <button type="button" role="tab" aria-selected={method === "QR"} className={`tab ${method === "QR" ? "is-active" : ""}`} onClick={() => setMethod("QR")}>QR พร้อมเพย์ (จำลอง)</button>
        </div>

        {method === "CARD" ? (
          <div className="card stack">
            <Field label="เลขบัตร" hint="บัตรทดสอบ: 4242 4242 4242 4242 = สำเร็จ · 4000 0000 0000 0002 = ธนาคารปฏิเสธ">
              <input className="input mono" inputMode="numeric" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} />
            </Field>
            <div className="row">
              <Field label="วันหมดอายุ (MM/YY)">
                <input className="input mono" value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} />
              </Field>
              <Field label="CVV">
                <input className="input mono" inputMode="numeric" maxLength={3} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value })} />
              </Field>
            </div>
            <Field label="ชื่อบนบัตร">
              <input className="input" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
            </Field>
          </div>
        ) : (
          <div className="card qr-box">
            <MockQr seed={cart.total} />
            <div className="stack">
              <strong>สแกนจ่าย {baht(cart.total)}</strong>
              <p className="muted small">QR นี้เป็นลายจำลอง สแกนจ่ายจริงไม่ได้ กดปุ่มยืนยันด้านขวาเพื่อจำลองว่าชำระเงินสำเร็จ</p>
            </div>
          </div>
        )}

        <label className="check">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>
            ฉันยอมรับ <Link to="/terms" target="_blank">ข้อกำหนดการใช้งานและลิขสิทธิ์</Link> — License Key ใช้ได้เฉพาะบัญชีของฉัน
            ห้ามทำซ้ำ แจกจ่าย หรือขายต่อไฟล์เกมและคีย์
          </span>
        </label>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>

      <aside className="card summary">
        <h2 className="section-title">สรุปคำสั่งซื้อ</h2>
        {cart.items.map(({ game }) => (
          <div key={game.id} className="summary__row"><span>{game.title}</span><span>{baht(game.price)}</span></div>
        ))}
        <div className="summary__row summary__total"><span>ยอดชำระ</span><span>{baht(cart.total)}</span></div>
        <button className="btn btn--primary btn--block" disabled={busy || !accept}>
          {busy ? "กำลังดำเนินการ…" : method === "CARD" ? `ชำระเงิน ${baht(cart.total)}` : "ยืนยันว่าสแกนจ่ายแล้ว"}
        </button>
        {!accept && <p className="muted small">ต้องยอมรับข้อกำหนดก่อนชำระเงิน</p>}
      </aside>
    </form>
  );
}
