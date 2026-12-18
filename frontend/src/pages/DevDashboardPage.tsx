import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Cover, Empty, Field, Notice, StatusBadge } from "../components/ui";
import { api, auth, type Category, type MyGame } from "../lib/api";
import { baht, fileSize, thaiDate } from "../lib/format";

interface Me {
  studioName: string | null;
  devStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
}

const MAX_MB = 50;

/** ส่ง FormData พร้อมแสดงความคืบหน้าการอัปโหลด */
function uploadWithProgress(method: "POST" | "PATCH", url: string, body: FormData, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `/api${url}`);
    if (auth.token) xhr.setRequestHeader("Authorization", `Bearer ${auth.token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status < 300) return resolve();
      try {
        reject(new Error(JSON.parse(xhr.responseText).error ?? "บันทึกไม่สำเร็จ"));
      } catch {
        reject(new Error(`บันทึกไม่สำเร็จ (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้"));
    xhr.send(body);
  });
}

const EMPTY = { title: "", categoryId: "", price: "", description: "" };

function GameForm({ editing, categories, onDone }: { editing: MyGame | null; categories: Category[]; onDone: () => void }) {
  const [form, setForm] = useState(
    editing ? { title: editing.title, categoryId: editing.categoryId, price: editing.price, description: editing.description } : EMPTY
  );
  const [cover, setCover] = useState<File | null>(null);
  const [shots, setShots] = useState<File[]>([]);
  const [gameFile, setGameFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function save(submit: boolean) {
    setError("");
    if (gameFile && gameFile.size > MAX_MB * 1024 * 1024) return setError(`ไฟล์เกมใหญ่เกิน ${MAX_MB} MB — ระบบทดลองใช้ไฟล์ขนาดเล็ก`);
    if (shots.length > 5) return setError("ภาพหน้าจอได้ไม่เกิน 5 รูป");
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => body.append(k, v));
    if (cover) body.append("cover", cover);
    shots.forEach((s) => body.append("screenshots", s));
    if (gameFile) body.append("gameFile", gameFile);
    if (submit) body.append("submit", "true");
    if (rights) body.append("confirmRights", "true");
    setProgress(0);
    try {
      await uploadWithProgress(editing ? "PATCH" : "POST", editing ? `/games/${editing.id}` : "/games", body, setProgress);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(true);
  };

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <h2 className="section-title">{editing ? `แก้ไข: ${editing.title}` : "เพิ่มเกมใหม่"}</h2>
      {editing?.rejectNote && <Notice tone="danger">เหตุผลที่ไม่อนุมัติ: {editing.rejectNote}</Notice>}
      <div className="form-grid">
        <Field label="ชื่อเกม"><input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="หมวดหมู่">
          <select className="input" required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">— เลือก —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="ราคา (บาท)" hint="ทศนิยม 2 ตำแหน่ง เช่น 199.00">
          <input
            className="input mono"
            type="number"
            min="0"
            max="99999.99"
            step="0.01"
            required
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            onBlur={() => form.price && setForm({ ...form, price: Number(form.price).toFixed(2) })}
          />
        </Field>
      </div>
      <Field label="คำอธิบาย"><textarea className="input" rows={4} required minLength={10} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <div className="form-grid">
        <Field label="รูปปก" hint={editing?.coverUrl ? "เลือกใหม่เพื่อแทนที่รูปเดิม" : "PNG, JPG, WEBP หรือ SVG"}>
          <input className="input" type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label="ภาพหน้าจอ (ไม่เกิน 5 รูป)" hint={editing?.screenshots.length ? `มีอยู่ ${editing.screenshots.length} รูป เลือกใหม่จะแทนที่ทั้งชุด` : undefined}>
          <input className="input" type="file" accept="image/*" multiple onChange={(e) => setShots(Array.from(e.target.files ?? []))} />
        </Field>
        <Field label={`ไฟล์เกม (ทดสอบ ไม่เกิน ${MAX_MB} MB)`} hint={editing?.fileName ? `ไฟล์ปัจจุบัน: ${editing.fileName} (${fileSize(editing.fileSize)})` : ".zip หรือไฟล์ใดก็ได้"}>
          <input className="input" type="file" onChange={(e) => setGameFile(e.target.files?.[0] ?? null)} />
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
        <span>ข้าพเจ้ารับรองว่าเป็นเจ้าของลิขสิทธิ์หรือได้รับอนุญาตให้จำหน่ายเกมนี้ และยอมรับ <Link to="/terms" target="_blank">ข้อกำหนดการใช้งาน</Link></span>
      </label>
      {progress !== null && (
        <div className="progress" aria-label="ความคืบหน้าการอัปโหลด"><div style={{ width: `${progress}%` }} /><span>{progress}%</span></div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="row">
        <button className="btn btn--primary" disabled={progress !== null || !rights}>ส่งให้ผู้ดูแลตรวจ</button>
        <button type="button" className="btn btn--ghost" disabled={progress !== null} onClick={() => save(false)}>บันทึกฉบับร่าง</button>
        <button type="button" className="btn btn--ghost" onClick={onDone}>ยกเลิก</button>
      </div>
    </form>
  );
}

export default function DevDashboardPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [games, setGames] = useState<MyGame[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<MyGame | "new" | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [profile, mine, cats] = await Promise.all([api<Me>("/auth/me"), api<MyGame[]>("/games/mine"), api<Category[]>("/games/categories")]);
      setMe(profile);
      setGames(mine);
      setCategories(cats);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(game: MyGame) {
    if (!window.confirm(`ลบเกม "${game.title}" ใช่ไหม? ลบแล้วกู้คืนไม่ได้`)) return;
    try {
      await api(`/games/${game.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!me) return error ? <Notice tone="danger">{error}</Notice> : <p className="muted">กำลังโหลด…</p>;

  return (
    <div className="stack">
      <div className="row row--between">
        <div>
          <h1 className="page-title">แดชบอร์ดผู้พัฒนา</h1>
          <p className="muted">{me.studioName}</p>
        </div>
        {me.devStatus === "APPROVED" && !editing && (
          <button type="button" className="btn btn--primary" onClick={() => setEditing("new")}>+ เพิ่มเกม</button>
        )}
      </div>

      {me.devStatus === "PENDING" && <Notice tone="warn">บัญชีผู้พัฒนากำลังรอผู้ดูแลระบบอนุมัติ เมื่ออนุมัติแล้วจะเพิ่มเกมได้</Notice>}
      {me.devStatus === "REJECTED" && <Notice tone="danger">คำขอเปิดบัญชีผู้พัฒนาไม่ได้รับการอนุมัติ กรุณาติดต่อผู้ดูแลระบบ</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}

      {editing && (
        <GameForm
          key={editing === "new" ? "new" : editing.id}
          editing={editing === "new" ? null : editing}
          categories={categories}
          onDone={() => {
            setEditing(null);
            void load();
          }}
        />
      )}

      <h2 className="section-title">เกมของฉัน ({games.length})</h2>
      {games.length === 0 ? (
        <Empty>ยังไม่มีเกม</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr><th>เกม</th><th>หมวดหมู่</th><th className="num">ราคา</th><th>ไฟล์</th><th>สถานะ</th><th>อัปเดต</th><th /></tr>
            </thead>
            <tbody>
              {games.map((g) => (
                <tr key={g.id}>
                  <td>
                    <div className="cell-game">
                      <Cover url={g.coverUrl} title={g.title} className="cover--mini" />
                      <div>
                        <strong>{g.title}</strong>
                        {g.status === "REJECTED" && g.rejectNote && <div className="danger small">{g.rejectNote}</div>}
                      </div>
                    </div>
                  </td>
                  <td>{g.category.name}</td>
                  <td className="num">{baht(g.price)}</td>
                  <td className="small">{g.fileName ? `${g.fileName} (${fileSize(g.fileSize)})` : "—"}</td>
                  <td><StatusBadge status={g.status} /></td>
                  <td className="small">{thaiDate(g.updatedAt)}</td>
                  <td className="actions">
                    {g.status === "APPROVED" ? (
                      <Link to={`/games/${g.slug}`} className="link small">ดูหน้าร้าน</Link>
                    ) : (
                      <button type="button" className="link small" onClick={() => setEditing(g)}>แก้ไข</button>
                    )}
                    <button type="button" className="link link--danger small" onClick={() => remove(g)}>ลบ</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
