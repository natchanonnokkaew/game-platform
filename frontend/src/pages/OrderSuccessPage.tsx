import { Link, Navigate, useLocation } from "react-router-dom";
import { CheckCircleIcon } from "../components/icons";
import type { Order } from "../lib/api";
import { baht, thaiDate } from "../lib/format";

export default function OrderSuccessPage() {
  const order = useLocation().state as Order | null;
  if (!order) return <Navigate to="/library" replace />;

  return (
    <div className="stack narrow">
      <div className="success-head">
        <CheckCircleIcon size={40} />
        <div>
          <h1 className="page-title">ชำระเงินสำเร็จ (จำลอง)</h1>
          <p className="muted">คำสั่งซื้อ {order.orderNumber} · {thaiDate(order.paidAt)} · อ้างอิง {order.paymentRef.slice(0, 12)}…</p>
        </div>
      </div>
      <div className="card stack">
        {order.items.map((item) => (
          <div key={item.game.slug} className="summary__row">
            <div>
              <strong>{item.game.title}</strong>
              <div className="mono key">{item.licenseKey}</div>
            </div>
            <span>{baht(item.price)}</span>
          </div>
        ))}
        <div className="summary__row summary__total"><span>ยอดชำระ</span><span>{baht(order.total)}</span></div>
      </div>
      <p className="muted small">License Key ผูกกับบัญชีของคุณและเกมนั้น ๆ เท่านั้น ดูคีย์ได้ตลอดในหน้าคลังเกม</p>
      <div className="row">
        <Link to="/library" className="btn btn--primary">ไปคลังเกมเพื่อดาวน์โหลด</Link>
        <Link to="/" className="btn btn--ghost">เลือกซื้อต่อ</Link>
      </div>
    </div>
  );
}
