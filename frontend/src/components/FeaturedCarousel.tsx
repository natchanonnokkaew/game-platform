import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Game } from "../lib/api";
import { api } from "../lib/api";
import { baht, fileSize } from "../lib/format";
import { loginHref, useSession } from "../lib/session";

const INTERVAL = 4500;

/**
 * แบนเนอร์เกมแนะนำ เลื่อนซ้าย–ขวาอัตโนมัติวนไปเรื่อย ๆ
 * กดลูกศรหรือจุดเพื่อเลื่อนเอง และหยุดชั่วคราวเมื่อเอาเมาส์ชี้
 * ต่อท้ายด้วยสไลด์แรกซ้ำหนึ่งใบ เพื่อให้วนกลับไปเริ่มต้นได้ต่อเนื่องไม่กระตุก
 */
export default function FeaturedCarousel({ games }: { games: Game[] }) {
  const { user, cartIds, ownedIds, refresh } = useSession();
  const navigate = useNavigate();
  const n = games.length;
  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const busy = useRef(false);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (n < 2 || busy.current) return;
      busy.current = true;
      if (dir === -1 && index === 0) {
        // กระโดดไปสไลด์ซ้ำท้ายสุดแบบไม่มีแอนิเมชัน แล้วค่อยเลื่อนถอยหลัง
        setAnimate(false);
        setIndex(n);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          setAnimate(true);
          setIndex(n - 1);
        }));
      } else {
        setAnimate(true);
        setIndex((i) => i + dir);
      }
      setTimeout(() => (busy.current = false), 650);
    },
    [index, n]
  );

  useEffect(() => {
    if (paused || n < 2) return;
    const t = window.setInterval(() => go(1), INTERVAL);
    return () => window.clearInterval(t);
  }, [go, paused, n]);

  // ถึงสไลด์ซ้ำท้ายสุดแล้ว → กลับไปสไลด์แรกแบบไม่มีแอนิเมชัน
  function onEnd() {
    if (index === n) {
      setAnimate(false);
      setIndex(0);
    }
  }

  async function addToCart(game: Game) {
    if (!user) return navigate(loginHref(`/games/${game.slug}`));
    await api("/cart", { method: "POST", body: JSON.stringify({ gameId: game.id }) }).catch(() => undefined);
    await refresh();
  }

  if (n === 0) return null;
  const slides = n > 1 ? [...games, games[0]] : games;
  const active = index % n;

  return (
    <section
      className="carousel card"
      aria-roledescription="carousel"
      aria-label="เกมแนะนำ"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="carousel__track"
        style={{ transform: `translateX(-${index * 100}%)`, transition: animate ? "transform 0.6s ease" : "none" }}
        onTransitionEnd={onEnd}
      >
        {slides.map((g, i) => {
          const owned = ownedIds.includes(g.id);
          const inCart = cartIds.includes(g.id);
          return (
            <article className="carousel__slide" key={`${g.id}-${i}`} aria-hidden={i % n !== active}>
              <div className="carousel__art">
                {g.coverUrl && <img className="carousel__blur" src={g.coverUrl} alt="" />}
                {g.coverUrl ? <img className="carousel__cover" src={g.coverUrl} alt={`ปกเกม ${g.title}`} /> : null}
              </div>
              <div className="carousel__info">
                <span className="carousel__pill">เกมแนะนำ</span>
                <h2 className="carousel__title">{g.title}</h2>
                <p className="carousel__desc">{g.description}</p>
                <div className="row" style={{ gap: 8 }}>
                  <span className="tag">{g.category.name}</span>
                  <span className="tag">{g.developer.studioName}</span>
                  <span className="tag">{fileSize(g.fileSize)}</span>
                </div>
                <span className="price price--lg">{baht(g.price)}</span>
                <div className="row">
                  <Link to={`/games/${g.slug}`} className="btn btn--primary" tabIndex={i % n === active ? 0 : -1}>ดูรายละเอียด</Link>
                  {owned ? (
                    <Link to="/library" className="btn btn--secondary" tabIndex={i % n === active ? 0 : -1}>มีในคลังแล้ว</Link>
                  ) : user?.role === "ADMIN" ? null : (
                    <button type="button" className="btn btn--secondary" disabled={inCart} tabIndex={i % n === active ? 0 : -1} onClick={() => addToCart(g)}>
                      {!user ? "เข้าสู่ระบบเพื่อซื้อ" : inCart ? "อยู่ในตะกร้าแล้ว" : "เพิ่มลงตะกร้า"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {n > 1 && (
        <>
          <button type="button" className="carousel__arrow carousel__arrow--prev" aria-label="เกมก่อนหน้า" onClick={() => go(-1)}>‹</button>
          <button type="button" className="carousel__arrow carousel__arrow--next" aria-label="เกมถัดไป" onClick={() => go(1)}>›</button>
          <div className="carousel__dots" role="tablist">
            {games.map((g, i) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-label={`ไปที่ ${g.title}`}
                className={`carousel__dot ${i === active ? "is-active" : ""}`}
                onClick={() => {
                  setAnimate(true);
                  setIndex(i);
                }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
