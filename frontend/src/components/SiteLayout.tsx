import { useEffect, useRef, useState } from "react";
import { NavLink, Link, Outlet, useNavigate, useSearchParams } from "react-router-dom";
import { CartIcon, HeartIcon, LogoMark, SearchIcon } from "./icons";
import { useShop } from "../store/shop";
import { auth } from "../lib/api";
import { SOON } from "../lib/soon";
import ThaiPattern from "./ThaiPattern";

const MENU = [
  { to: "/", label: "ร้านค้า", end: true },
  { to: "/library", label: "คลังเกม" },
  { to: "/community", label: "คอมมูนิตี้", soon: true },
  { to: "/profile", label: "โปรไฟล์", soon: true },
];
type UserMenuItem = { to: string; label: string; soon?: boolean } | { divider: true };

/** เมนูผู้ใช้ — ทางเข้าหน้าแดชบอร์ดและหน้าเข้าสู่ระบบ */
function UserMenu() {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const shop = useShop();
  const accountName = auth.user?.displayName?.trim() || auth.user?.email?.trim() || "?";
  const accountInitial = Array.from(accountName)[0]?.toLocaleUpperCase("th-TH") ?? "?";

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const role = auth.token ? auth.user?.role : undefined;
  const isSignedIn = Boolean(auth.token && auth.user);
  const items: UserMenuItem[] = [
    { to: "/profile", label: "โปรไฟล์ของฉัน", soon: true },
    { to: "/profile/edit", label: "แก้ไขโปรไฟล์", soon: true },
    { to: "/account/security", label: "ตั้งค่า" },
    { to: "/library", label: "คลังเกม" },
    ...(role === "DEVELOPER" ? [{ divider: true as const }, { to: "/developer", label: "แดชบอร์ดผู้พัฒนา" }] : []),
    ...(role === "ADMIN" ? [{ divider: true as const }, { to: "/admin", label: "แดชบอร์ดผู้ดูแลระบบ" }] : []),
    { divider: true as const },
    isSignedIn
      ? { to: "/login", label: "ออกจากระบบ" }
      : { to: "/login", label: "เข้าสู่ระบบ" },
  ];

  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="avatar"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="เมนูผู้ใช้"
        onClick={() => setOpen((v) => !v)}
        style={{ border: "none", cursor: "pointer", font: "inherit", padding: 0 }}
      >
        {accountInitial}
      </button>

      {open && (
        <div role="menu" className="user-menu">
          {items.map((item, i) =>
            "divider" in item ? (
              <span key={`d${i}`} className="user-menu__divider" />
            ) : item.soon ? (
              <span
                key={item.to}
                role="menuitem"
                aria-disabled="true"
                title={SOON}
                className="user-menu__item is-soon"
              >
                {item.label}
                <span className="soon-badge">เร็ว ๆ นี้</span>
              </span>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                role="menuitem"
                className="user-menu__item"
                onClick={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  if (item.to === "/login" && isSignedIn) {
                    auth.clear();
                    void shop.refreshAccountData();
                  }
                  navigate(item.to);
                }}
              >
                {item.label}
              </Link>
            )
          )}
        </div>
      )}
    </div>
  );
}

/** ช่องค้นหาหลัก — ส่งคำค้นไปหน้าร้านค้าผ่าน query string */
function GlobalSearch() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const navigate = useNavigate();
  const shop = useShop();
  const term = q.trim().toLocaleLowerCase("th-TH");
  const suggestions = term
    ? shop.approvedGames
        .filter((game) => `${game.title} ${game.dev} ${game.genre}`.toLocaleLowerCase("th-TH").includes(term))
        .slice(0, 6)
    : [];

  return (
    <form
      className="nav-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        navigate(term ? `/?q=${encodeURIComponent(term)}` : "/");
      }}
    >
      <label htmlFor="global-search" className="sr-only">
        ค้นหาเกม
      </label>
      <SearchIcon />
      <input
        id="global-search"
        type="search"
        placeholder="ค้นหาเกม ผู้พัฒนา หรือแท็ก"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls="game-search-suggestions"
      />
      {suggestions.length > 0 && (
        <div id="game-search-suggestions" className="search-suggestions" role="listbox" aria-label="เกมที่ตรงกับคำค้น">
          {suggestions.map((game) => (
            <button
              key={game.id}
              type="button"
              role="option"
              aria-selected="false"
              className="search-suggestion"
              onClick={() => {
                setQ("");
                navigate(`/games/${game.slug}`);
              }}
            >
              <span className="search-suggestion__title">{game.title}</span>
              <span className="search-suggestion__meta">{game.dev} · {game.genre}</span>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

export function Navbar() {
  const { count } = useShop();

  return (
    <header className="navbar">
      <div className="shell navbar__inner">
        <Link to="/" className="brand">
          <LogoMark />
          <span className="brand__name">HAFTSTAR GAME</span>
        </Link>

        <nav aria-label="เมนูหลัก" className="nav-links">
          {MENU.map((item) =>
            item.soon ? (
              <span key={item.to} className="nav-link is-soon" aria-disabled="true" title={SOON}>
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "nav-link is-active" : "nav-link")}
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        <GlobalSearch />

        <div className="nav-actions">
          <button type="button" className="icon-btn is-soon" aria-disabled="true" aria-label={`รายการที่ต้องการ (${SOON})`} title={`Wishlist · ${SOON}`}>
            <HeartIcon />
          </button>
          <Link to="/cart" className="icon-btn" aria-label={`ตะกร้าสินค้า ${count} รายการ`}>
            <CartIcon />
            {count > 0 && <span className="badge-count">{count}</span>}
          </Link>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer style={{ borderTop: "1px solid var(--border-soft)", background: "var(--surface-nav)" }}>
      <div
        className="shell"
        style={{
          paddingBlock: 28,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          gap: 16,
          color: "var(--text-muted)",
          fontSize: 14,
        }}
      >
        <span>© 2569 HAFTSTAR GAME · ระบบแพลตฟอร์มจำหน่ายและจัดการเกมดิจิทัล</span>
        <nav aria-label="ลิงก์ท้ายหน้า" className="row" style={{ gap: 16 }}>
          {auth.token && auth.user?.role === "DEVELOPER" && (
            <Link to="/developer" style={{ color: "var(--text-muted)" }}>
              สำหรับผู้พัฒนา
            </Link>
          )}
          {auth.token && auth.user?.role === "ADMIN" && (
            <Link to="/admin" style={{ color: "var(--text-muted)" }}>
              ผู้ดูแลระบบ
            </Link>
          )}
          <Link to="/login" style={{ color: "var(--text-muted)" }}>
            เข้าสู่ระบบ
          </Link>
          <span>ชำระเงินผ่านระบบจำลอง · เชื่อมต่อผ่าน HTTPS</span>
        </nav>
      </div>
    </footer>
  );
}

export default function SiteLayout() {
  return (
    <div className="app-shell">
      <ThaiPattern variant="soft" />

      <Navbar />
      <main className="shell page">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
