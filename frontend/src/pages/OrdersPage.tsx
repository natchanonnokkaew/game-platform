import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Empty, Notice } from "../components/ui";
import { api, type Order } from "../lib/api";
import { baht, thaiDate } from "../lib/format";

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Order[]>("/orders").then(setOrders).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!orders) return <p className="muted">กำลังโหลด…</p>;

  return (
    <div className="stack">
      <h1 className="page-title">ประวัติการสั่งซื้อ</h1>
      {orders.length === 0 ? (
        <Empty>ยังไม่มีคำสั่งซื้อ <Link to="/">เลือกซื้อเกม</Link></Empty>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr><th>เลขคำสั่งซื้อ</th><th>วันที่</th><th>รายการ</th><th>ช่องทาง</th><th className="num">ยอดชำระ</th></tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="mono">{o.orderNumber}</td>
                  <td>{thaiDate(o.paidAt)}</td>
                  <td>{o.items.map((i) => i.game.title).join(", ")}</td>
                  <td>{o.payMethod === "CARD" ? "บัตร (จำลอง)" : "QR (จำลอง)"}</td>
                  <td className="num">{baht(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
