import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CartIcon, LogoMark, SearchIcon } from "./icons";
import ThaiPattern from "./ThaiPattern";
import { api, type Game } from "../lib/api";
import { loginHref, useSession } from "../lib/session";

/** ช่องค้นหาหลัก พร้อมรายการแนะนำขณะพิมพ์ */
function GlobalSearch() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [games, setGames] = useState<Game[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    api<Game[]>("/games").then(setGames).catch(() => undefined);
  }, []);

  const term = q.trim().toLocaleLowerCase("th-TH");
  const suggestions = term
    ? games
        .filter((g) => `${g.title} ${g.developer.studioName} ${g.category.name}`.toLocaleLowerCase("th-TH").includes(term))
        .slice(0, 6)
    : [];

  return (
    <form
      className="nav-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : "/");
      }}
    >
      <SearchIcon />
      <input type="search" placeholder="ค้นหาเกม ผู้พัฒนา หรือหมวดหมู่" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหาเกม" />
      {suggestions.length > 0 && (
        <div className="search-suggestions" role="listbox" aria-label="เกมที่ตรงกับคำค้น">
          {suggestions.map((g) => (
            <button
              key={g.id}
              type="button"
              role="option"
              aria-selected="false"
              className="search-suggestion"
              onClick={() => {
                setQ("");
                navigate(`/games/${g.slug}`);
              }}
            >
              <span className="search-suggestion__title">{g.title}</span>
              <span className="search-suggestion__meta">{g.developer.studioName} · {g.category.name}</span>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

/** เมนูผู้ใช้ (กดที่วงกลมตัวอักษร) */
function UserMenu() {
  const { user, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (!user) return null;
  const initial = Array.from(user.displayName.trim() || user.email)[0]?.toLocaleUpperCase("th-TH") ?? "?";
  const items: Array<{ to: string; label: string } | null> = [
    ...(user.role !== "ADMIN" ? [{ to: "/library", label: "คลังเกม" }, { to: "/orders", label: "ประวัติการสั่งซื้อ" }] : []),
    ...(user.role === "DEVELOPER" ? [null, { to: "/developer", label: "แดชบอร์ดผู้พัฒนา" }] : []),
    ...(user.role === "ADMIN" ? [{ to: "/admin", label: "แดชบอร์ดผู้ดูแลระบบ" }] : []),
    null,
  ];

  return (
    <div ref={box} style={{ position: "relative" }}>
      <button
        type="button"
        className="avatar"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="เมนูผู้ใช้"
        title={`${user.displayName} (${user.email})`}
        onClick={() => setOpen((v) => !v)}
        style={{ border: "none", cursor: "pointer", font: "inherit", color: "var(--text)", padding: 0 }}
      >
        {initial}
      </button>
      {open && (
        <div role="menu" className="user-menu">
          <div className="user-menu__item" style={{ cursor: "default", color: "var(--text-muted)", fontSize: 13 }}>
            {user.displayName}
            <br />
            {user.email}
          </div>
          <span className="user-menu__divider" />
          {items.map((it, i) =>
            it ? (
              <Link key={it.to} to={it.to} role="menuitem" className="user-menu__item" onClick={() => setOpen(false)}>
                {it.label}
              </Link>
            ) : (
              <span key={`d${i}`} className="user-menu__divider" />
            )
          )}
          <button
            type="button"
            role="menuitem"
            className="user-menu__item"
            style={{ background: "none", border: 0, textAlign: "left", font: "inherit", width: "100%", cursor: "pointer" }}
            onClick={() => {
              setOpen(false);
              signOut();
              navigate("/");
            }}
          >
            ออกจากระบบ
          </button>
        </div>
      )}
    </div>
  );
}

/** โครงหน้าเว็บ: พื้นหลังลายไทย + แถบนำทาง + เนื้อหา + ท้ายเว็บ */
export default function Layout() {
  const { user, cartIds } = useSession();
  const location = useLocation();
  const isGuest = !user;

  return (
    <div className="app-shell">
      <ThaiPattern variant="soft" />

      <header className="navbar">
        <div className="shell navbar__inner">
          <Link to="/" className="brand">
            <LogoMark />
            <span className="brand__name">HAFTSTAR GAME</span>
          </Link>

          <nav aria-label="เมนูหลัก" className="nav-links">
            <NavLink to="/" end className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}>ร้านค้า</NavLink>
            {user && user.role !== "ADMIN" && (
              <>
                <NavLink to="/library" className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}>คลังเกม</NavLink>
                <NavLink to="/orders" className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}>ประวัติการสั่งซื้อ</NavLink>
              </>
            )}
            {user?.role === "DEVELOPER" && (
              <NavLink to="/developer" className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}>ผู้พัฒนา</NavLink>
            )}
            {user?.role === "ADMIN" && (
              <NavLink to="/admin" className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}>ผู้ดูแลระบบ</NavLink>
            )}
            {isGuest && <span className="guest-pill">โหมดผู้เยี่ยมชม</span>}
          </nav>

          <GlobalSearch />

          {isGuest ? (
            <div className="nav-actions">
              <Link to={loginHref(location.pathname + location.search)} className="btn btn--secondary btn--sm">เข้าสู่ระบบ</Link>
              <Link to="/register" className="btn btn--primary btn--sm">สมัครสมาชิก</Link>
            </div>
          ) : (
            <div className="nav-actions">
              {user.role !== "ADMIN" && (
                <Link to="/cart" className="icon-btn" aria-label={`ตะกร้าสินค้า ${cartIds.length} รายการ`}>
                  <CartIcon />
                  {cartIds.length > 0 && <span className="badge-count">{cartIds.length}</span>}
                </Link>
              )}
              <UserMenu />
            </div>
          )}
        </div>
      </header>

      <main className="shell main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="shell footer__inner">
          <span>© 2569 HAFTSTAR GAME · เว็บขายเกมแบบทดลอง · ชำระเงินผ่านระบบจำลอง ไม่มีการตัดเงินจริง</span>
          <Link to="/terms">ข้อกำหนดการใช้งานและลิขสิทธิ์</Link>
        </div>
      </footer>
    </div>
  );
}
