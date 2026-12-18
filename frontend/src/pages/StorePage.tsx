import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import GameCard from "../components/GameCard";
import FeaturedCarousel from "../components/FeaturedCarousel";
import { Empty, Notice } from "../components/ui";
import { api, type Category, type Game } from "../lib/api";
import { baht } from "../lib/format";

export default function StorePage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "new";
  const [games, setGames] = useState<Game[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [all, setAll] = useState<Game[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Category[]>("/games/categories").then(setCategories).catch(() => undefined);
    api<Game[]>("/games").then(setAll).catch(() => undefined);
  }, []);

  useEffect(() => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    if (sort !== "new") query.set("sort", sort);
    setError("");
    api<Game[]>(`/games?${query}`)
      .then(setGames)
      .catch((e: Error) => {
        setGames([]);
        setError(e.message);
      });
  }, [q, category, sort]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  return (
    <div className="stack">
      {!q && !category && <FeaturedCarousel games={all.slice(0, 6)} />}

      {!q && !category && all.length > 0 && (
        <section className="marquee" aria-label="เกมทั้งหมดในร้าน">
          <div className="marquee__track">
            {[...all, ...all].map((g, i) => (
              <Link key={`${g.id}-${i}`} to={`/games/${g.slug}`} className="marquee__item" tabIndex={i < all.length ? 0 : -1} aria-hidden={i >= all.length}>
                {g.coverUrl && <img src={g.coverUrl} alt={`ปกเกม ${g.title}`} loading="lazy" />}
                <span className="marquee__name">{g.title}</span>
                <span className="marquee__price">{baht(g.price)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <h1 className="page-title">ร้านค้าเกม</h1>

      <div className="filters">
        <div className="chips" role="tablist" aria-label="หมวดหมู่">
          <button type="button" className={`chip ${!category ? "is-active" : ""}`} onClick={() => update("category", "")}>ทั้งหมด</button>
          {categories.map((c) => (
            <button key={c.id} type="button" className={`chip ${category === c.slug ? "is-active" : ""}`} onClick={() => update("category", c.slug)}>
              {c.name}
            </button>
          ))}
        </div>
        <select className="input input--sm" value={sort} onChange={(e) => update("sort", e.target.value === "new" ? "" : e.target.value)} aria-label="เรียงลำดับ">
          <option value="new">ใหม่ล่าสุด</option>
          <option value="price_asc">ราคาต่ำ → สูง</option>
          <option value="price_desc">ราคาสูง → ต่ำ</option>
        </select>
      </div>

      {q && <p className="muted">ผลการค้นหา “{q}” <button type="button" className="link" onClick={() => update("q", "")}>ล้างคำค้น</button></p>}
      {error && <Notice tone="danger">โหลดรายการเกมไม่สำเร็จ: {error} — ตรวจว่า backend และฐานข้อมูลเปิดอยู่</Notice>}

      {games === null ? (
        <p className="muted">กำลังโหลด…</p>
      ) : games.length === 0 ? (
        !error && <Empty>ไม่พบเกมที่ตรงกับเงื่อนไข</Empty>
      ) : (
        <>
          <p className="muted small">แสดง {games.length} เกม</p>
          <div className="grid">{games.map((g) => <GameCard key={g.id} game={g} />)}</div>
        </>
      )}
    </div>
  );
}
