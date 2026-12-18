import { useCallback, useEffect, useState } from "react";
import { Badge, Cover, Empty, Notice, StatusBadge } from "../components/ui";
import { api, downloadFile, type GameStatus, type Role } from "../lib/api";
import { baht, fileSize, thaiDate } from "../lib/format";

interface Stats {
  users: number;
  approvedGames: number;
  pendingGames: number;
  pendingDevelopers: number;
  orders: number;
  revenue: string;
}

interface AdminGame {
  id: string;
  title: string;
  slug: string;
  description: string;
  price: string;
  coverUrl: string | null;
  screenshots: string[];
  fileName: string | null;
  fileSize: number | null;
  status: GameStatus;
  rejectNote: string | null;
  updatedAt: string;
  category: { name: string };
  developer: { studioName: string | null; email: string };
  _count: { orderItems: number };
}

interface Developer {
  id: string;
  email: string;
  displayName: string;
  studioName: string | null;
  devStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
  createdAt: string;
}

interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  emailVerifiedAt: string | null;
  suspendedAt: string | null;
  createdAt: string;
  _count: { orders: number; games: number };
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  total: string;
  payMethod: "CARD" | "QR";
  paidAt: string;
  user: { email: string; displayName: string };
  items: Array<{ id: string; price: string; licenseKey: string; keyRevokedAt: string | null; downloadCount: number; game: { title: string } }>;
}

const TABS = [
  ["overview", "ภาพรวม"],
  ["games", "ตรวจเกม"],
  ["developers", "ผู้พัฒนา"],
  ["users", "ผู้ใช้"],
  ["orders", "คำสั่งซื้อและคีย์"],
] as const;
type Tab = (typeof TABS)[number][0];

const ROLE_LABEL: Record<Role, string> = { PLAYER: "ผู้เล่น", DEVELOPER: "ผู้พัฒนา", ADMIN: "ผู้ดูแลระบบ" };

/** หน้าตรวจเกมทีละเกม: ดูข้อมูล ดาวน์โหลดไฟล์มาทดสอบ แล้วอนุมัติหรือไม่อนุมัติ */
function ReviewPanel({ game, onClose, onDone }: { game: AdminGame; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function review(approve: boolean) {
    setError("");
    try {
      await api(`/admin/games/${game.id}/review`, { method: "PATCH", body: JSON.stringify({ approve, note: note || undefined }) });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="card stack review">
      <div className="row row--between">
        <h2 className="section-title">ตรวจเกม: {game.title}</h2>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>ปิด</button>
      </div>
      <div className="review__grid">
        <Cover url={game.coverUrl} title={game.title} />
        <div className="stack">
          <p className="muted small">{game.developer.studioName} ({game.developer.email}) · {game.category.name} · {baht(game.price)}</p>
          <p className="prewrap">{game.description}</p>
          {game.screenshots.length > 0 && <div className="shots">{game.screenshots.map((s) => <img key={s} src={s} alt="ภาพหน้าจอ" />)}</div>}
          <ul className="checklist small">
            <li>{game.coverUrl ? "✓" : "✗"} รูปปก</li>
            <li>{game.screenshots.length ? `✓ ภาพหน้าจอ ${game.screenshots.length} รูป` : "– ไม่มีภาพหน้าจอ"}</li>
            <li>{game.fileName ? `✓ ไฟล์เกม ${game.fileName} (${fileSize(game.fileSize)})` : "✗ ไม่มีไฟล์เกม"}</li>
          </ul>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={!game.fileName}
            onClick={() => downloadFile(`/admin/games/${game.id}/download`, game.fileName ?? "game.zip").catch((e: Error) => setError(e.message))}
          >
            ดาวน์โหลดไฟล์เกมมาทดสอบ
          </button>
        </div>
      </div>
      {game.status === "PENDING" ? (
        <>
          <textarea className="input" rows={2} placeholder="เหตุผล (จำเป็นเมื่อไม่อนุมัติ)" value={note} onChange={(e) => setNote(e.target.value)} />
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => review(true)}>อนุมัติ วางขาย</button>
            <button type="button" className="btn btn--danger" onClick={() => review(false)}>ไม่อนุมัติ</button>
          </div>
        </>
      ) : (
        error && <Notice tone="danger">{error}</Notice>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [games, setGames] = useState<AdminGame[]>([]);
  const [gameFilter, setGameFilter] = useState<GameStatus | "">("PENDING");
  const [reviewing, setReviewing] = useState<AdminGame | null>(null);
  const [devs, setDevs] = useState<Developer[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [s, g, d, u, o] = await Promise.all([
        api<Stats>("/admin/stats"),
        api<AdminGame[]>(`/admin/games${gameFilter ? `?status=${gameFilter}` : ""}`),
        api<Developer[]>("/admin/developers"),
        api<AdminUser[]>("/admin/users"),
        api<AdminOrder[]>("/admin/orders"),
      ]);
      setStats(s);
      setGames(g);
      setDevs(d);
      setUsers(u);
      setOrders(o);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [gameFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = (fn: () => Promise<unknown>) => fn().then(load).catch((e: Error) => setError(e.message));

  return (
    <div className="stack">
      <h1 className="page-title">แดชบอร์ดผู้ดูแลระบบ</h1>
      <div className="tabs">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" className={`tab ${tab === key ? "is-active" : ""}`} onClick={() => setTab(key)}>
            {label}
            {key === "games" && stats?.pendingGames ? <span className="count">{stats.pendingGames}</span> : null}
            {key === "developers" && stats?.pendingDevelopers ? <span className="count">{stats.pendingDevelopers}</span> : null}
          </button>
        ))}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      {tab === "overview" && stats && (
        <div className="stats">
          <div className="card stat"><span>ผู้ใช้ทั้งหมด</span><strong>{stats.users}</strong></div>
          <div className="card stat"><span>เกมที่วางขาย</span><strong>{stats.approvedGames}</strong></div>
          <div className="card stat"><span>เกมรอตรวจ</span><strong>{stats.pendingGames}</strong></div>
          <div className="card stat"><span>ผู้พัฒนารออนุมัติ</span><strong>{stats.pendingDevelopers}</strong></div>
          <div className="card stat"><span>คำสั่งซื้อ</span><strong>{stats.orders}</strong></div>
          <div className="card stat"><span>ยอดขายรวม (จำลอง)</span><strong>{baht(stats.revenue)}</strong></div>
        </div>
      )}

      {tab === "games" && (
        <>
          {reviewing && <ReviewPanel game={reviewing} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); void load(); }} />}
          <select className="input input--sm" value={gameFilter} onChange={(e) => setGameFilter(e.target.value as GameStatus | "")}>
            <option value="PENDING">รอตรวจสอบ</option>
            <option value="APPROVED">วางขายแล้ว</option>
            <option value="REJECTED">ไม่อนุมัติ</option>
            <option value="">ทั้งหมด</option>
          </select>
          {games.length === 0 ? (
            <Empty>ไม่มีเกมในสถานะนี้</Empty>
          ) : (
            <div className="card table-wrap">
              <table className="table">
                <thead><tr><th>เกม</th><th>ผู้พัฒนา</th><th className="num">ราคา</th><th>สถานะ</th><th>ขายได้</th><th>อัปเดต</th><th /></tr></thead>
                <tbody>
                  {games.map((g) => (
                    <tr key={g.id}>
                      <td><div className="cell-game"><Cover url={g.coverUrl} title={g.title} className="cover--mini" /><strong>{g.title}</strong></div></td>
                      <td>{g.developer.studioName}</td>
                      <td className="num">{baht(g.price)}</td>
                      <td><StatusBadge status={g.status} /></td>
                      <td>{g._count.orderItems}</td>
                      <td className="small">{thaiDate(g.updatedAt)}</td>
                      <td className="actions">
                        <button type="button" className="link small" onClick={() => setReviewing(g)}>{g.status === "PENDING" ? "ตรวจ" : "ดู"}</button>
                        {g.status === "APPROVED" && (
                          <button
                            type="button"
                            className="link link--danger small"
                            onClick={() => window.confirm(`ถอด "${g.title}" ออกจากร้าน?`) && act(() => api(`/admin/games/${g.id}/unpublish`, { method: "PATCH", body: "{}" }))}
                          >
                            ถอดออก
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "developers" && (
        devs.length === 0 ? <Empty>ยังไม่มีบัญชีผู้พัฒนา</Empty> : (
          <div className="card table-wrap">
            <table className="table">
              <thead><tr><th>สตูดิโอ</th><th>ผู้ติดต่อ</th><th>สมัครเมื่อ</th><th>สถานะ</th><th /></tr></thead>
              <tbody>
                {devs.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.studioName}</strong></td>
                    <td>{d.displayName}<div className="muted small">{d.email}</div></td>
                    <td className="small">{thaiDate(d.createdAt)}</td>
                    <td>
                      <Badge tone={d.devStatus === "APPROVED" ? "ok" : d.devStatus === "REJECTED" ? "danger" : "warn"}>
                        {d.devStatus === "APPROVED" ? "อนุมัติแล้ว" : d.devStatus === "REJECTED" ? "ไม่อนุมัติ" : "รออนุมัติ"}
                      </Badge>
                    </td>
                    <td className="actions">
                      {d.devStatus !== "APPROVED" && <button type="button" className="link small" onClick={() => act(() => api(`/admin/developers/${d.id}/review`, { method: "PATCH", body: JSON.stringify({ approve: true }) }))}>อนุมัติ</button>}
                      {d.devStatus !== "REJECTED" && <button type="button" className="link link--danger small" onClick={() => act(() => api(`/admin/developers/${d.id}/review`, { method: "PATCH", body: JSON.stringify({ approve: false }) }))}>ไม่อนุมัติ</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "users" && (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>ผู้ใช้</th><th>บทบาท</th><th>อีเมล</th><th>คำสั่งซื้อ</th><th>สถานะ</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.displayName}</strong><div className="muted small">สมัคร {thaiDate(u.createdAt)}</div></td>
                  <td>{ROLE_LABEL[u.role]}</td>
                  <td>{u.email}{!u.emailVerifiedAt && <div className="muted small">ยังไม่ยืนยันอีเมล</div>}</td>
                  <td>{u._count.orders}</td>
                  <td>{u.suspendedAt ? <Badge tone="danger">ถูกระงับ</Badge> : <Badge tone="ok">ใช้งานได้</Badge>}</td>
                  <td className="actions">
                    {u.role !== "ADMIN" && (
                      <button
                        type="button"
                        className={`link small ${u.suspendedAt ? "" : "link--danger"}`}
                        onClick={() => act(() => api(`/admin/users/${u.id}/status`, { method: "PATCH", body: JSON.stringify({ suspended: !u.suspendedAt }) }))}
                      >
                        {u.suspendedAt ? "ปลดระงับ" : "ระงับบัญชี"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "orders" && (
        orders.length === 0 ? <Empty>ยังไม่มีคำสั่งซื้อ</Empty> : (
          <div className="card table-wrap">
            <table className="table">
              <thead><tr><th>คำสั่งซื้อ</th><th>ผู้ซื้อ</th><th>เกม / License Key</th><th className="num">ยอด</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><span className="mono small">{o.orderNumber}</span><div className="muted small">{thaiDate(o.paidAt)} · {o.payMethod === "CARD" ? "บัตร" : "QR"} (จำลอง)</div></td>
                    <td>{o.user.displayName}<div className="muted small">{o.user.email}</div></td>
                    <td>
                      {o.items.map((i) => (
                        <div key={i.id} className="key-line">
                          <span>{i.game.title}</span>
                          <code className={`mono small ${i.keyRevokedAt ? "revoked" : ""}`}>{i.licenseKey}</code>
                          <span className="muted small">โหลด {i.downloadCount} ครั้ง</span>
                          <button
                            type="button"
                            className={`link small ${i.keyRevokedAt ? "" : "link--danger"}`}
                            onClick={() => act(() => api(`/admin/licenses/${i.id}`, { method: "PATCH", body: JSON.stringify({ revoked: !i.keyRevokedAt }) }))}
                          >
                            {i.keyRevokedAt ? "คืนสิทธิ์" : "เพิกถอนคีย์"}
                          </button>
                        </div>
                      ))}
                    </td>
                    <td className="num">{baht(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
