import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cover, Empty, Notice } from "../components/ui";
import { api } from "../lib/api";
import { baht } from "../lib/format";
import { useSession } from "../lib/session";

interface Cart {
  items: Array<{ gameId: string; game: { id: string; title: string; slug: string; price: string; coverUrl: string | null; status: string } }>;
  total: string;
}

export default function CartPage() {
  const { refresh } = useSession();
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState("");

  const load = () => api<Cart>("/cart").then(setCart).catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  async function remove(gameId: string) {
    await api(`/cart/${gameId}`, { method: "DELETE" });
    await Promise.all([load(), refresh()]);
  }

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!cart) return <p className="muted">กำลังโหลด…</p>;

  return (
    <div className="stack">
      <h1 className="page-title">ตะกร้าสินค้า</h1>
      {cart.items.length === 0 ? (
        <Empty>ยังไม่มีเกมในตะกร้า <Link to="/">เลือกซื้อเกม</Link></Empty>
      ) : (
        <div className="two-col">
          <div className="stack">
            {cart.items.map(({ game }) => (
              <div key={game.id} className="card line-item">
                <Cover url={game.coverUrl} title={game.title} className="cover--thumb" />
                <div className="line-item__main">
                  <Link to={`/games/${game.slug}`}><strong>{game.title}</strong></Link>
                  {game.status !== "APPROVED" && <span className="danger small">เกมนี้ไม่ได้วางขายแล้ว กรุณานำออก</span>}
                </div>
                <span className="price">{baht(game.price)}</span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => remove(game.id)}>นำออก</button>
              </div>
            ))}
          </div>
          <aside className="card summary">
            <div className="summary__row"><span>จำนวน</span><span>{cart.items.length} เกม</span></div>
            <div className="summary__row summary__total"><span>ยอดรวม</span><span>{baht(cart.total)}</span></div>
            <Link to="/checkout" className="btn btn--primary btn--block">ไปชำระเงิน (จำลอง)</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
