import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Cover, Notice } from "../components/ui";
import { api, type Game } from "../lib/api";
import { baht, fileSize, thaiDate } from "../lib/format";
import { loginHref, useSession } from "../lib/session";

export default function GameDetailPage() {
  const { slug } = useParams();
  const { user, cartIds, ownedIds, refresh } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Game>(`/games/${slug}`).then(setGame).catch((e: Error) => setError(e.message));
  }, [slug]);

  if (error) return <Notice tone="danger">{error} <Link to="/">กลับไปร้านค้า</Link></Notice>;
  if (!game) return <p className="muted">กำลังโหลด…</p>;

  const owned = ownedIds.includes(game.id);
  const inCart = cartIds.includes(game.id);

  async function addToCart(goToCart: boolean) {
    if (!user) return navigate(loginHref(location.pathname));
    setBusy(true);
    try {
      if (!inCart) await api("/cart", { method: "POST", body: JSON.stringify({ gameId: game!.id }) });
      await refresh();
      if (goToCart) navigate("/cart");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="detail">
      <Cover url={game.coverUrl} title={game.title} className="detail__cover" />
      <div className="stack">
        <div>
          <span className="game-card__cat">{game.category.name}</span>
          <h1 className="page-title">{game.title}</h1>
          <p className="muted">โดย {game.developer.studioName} · วางขาย {thaiDate(game.publishedAt)}</p>
        </div>

        <div className="card buy-box">
          <span className="price price--lg">{baht(game.price)}</span>
          {owned ? (
            <Link to="/library" className="btn btn--primary">อยู่ในคลังเกมแล้ว — ไปดาวน์โหลด</Link>
          ) : user?.role === "ADMIN" ? (
            <p className="muted small">บัญชีผู้ดูแลระบบใช้ทดสอบการตรวจเกม ให้ใช้บัญชีผู้เล่นเพื่อทดลองซื้อ</p>
          ) : (
            <div className="row">
              <button type="button" className="btn btn--primary" disabled={busy} onClick={() => addToCart(true)}>ซื้อเลย</button>
              <button type="button" className="btn btn--ghost" disabled={busy || inCart} onClick={() => addToCart(false)}>
                {inCart ? "อยู่ในตะกร้าแล้ว" : "เพิ่มลงตะกร้า"}
              </button>
            </div>
          )}
          <p className="muted small">ไฟล์เกม: {game.fileName ?? "—"} ({fileSize(game.fileSize)}) · ได้รับ License Key ทันทีหลังชำระเงิน</p>
        </div>

        <section>
          <h2 className="section-title">รายละเอียด</h2>
          <p className="prewrap">{game.description}</p>
        </section>

        {game.screenshots.length > 0 && (
          <section>
            <h2 className="section-title">ภาพตัวอย่าง</h2>
            <div className="shots">{game.screenshots.map((url) => <img key={url} src={url} alt={`ภาพตัวอย่าง ${game.title}`} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}
