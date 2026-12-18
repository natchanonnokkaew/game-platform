import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cover, Empty, Notice } from "../components/ui";
import { DownloadIcon } from "../components/icons";
import { api, downloadFile, type LibraryItem } from "../lib/api";
import { fileSize, thaiDate } from "../lib/format";

const mask = (key: string) => key.replace(/^(HAFT)-.{5}-.{5}-.{5}-/, "$1-•••••-•••••-•••••-");

export default function LibraryPage() {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);

  const load = () => api<LibraryItem[]>("/library").then(setItems).catch((e: Error) => setMessage({ tone: "danger", text: e.message }));
  useEffect(() => {
    void load();
  }, []);

  async function download(item: LibraryItem) {
    setMessage(null);
    try {
      await downloadFile(`/library/${item.gameId}/download`, item.game.fileName ?? "game.zip");
      setMessage({ tone: "ok", text: `เริ่มดาวน์โหลด ${item.game.title} แล้ว` });
      void load();
    } catch (e) {
      setMessage({ tone: "danger", text: (e as Error).message });
    }
  }

  async function copy(key: string) {
    await navigator.clipboard?.writeText(key).catch(() => undefined);
    setMessage({ tone: "ok", text: "คัดลอก License Key แล้ว" });
  }

  if (!items) return message ? <Notice tone="danger">{message.text}</Notice> : <p className="muted">กำลังโหลด…</p>;

  return (
    <div className="stack">
      <h1 className="page-title">คลังเกมของฉัน</h1>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {items.length === 0 ? (
        <Empty>ยังไม่มีเกมในคลัง <Link to="/">เลือกซื้อเกม</Link></Empty>
      ) : (
        items.map((item) => (
          <div key={item.id} className="card library-item">
            <Cover url={item.game.coverUrl} title={item.game.title} className="cover--thumb" />
            <div className="library-item__main">
              <Link to={`/games/${item.game.slug}`}><strong>{item.game.title}</strong></Link>
              <span className="muted small">
                {item.game.developer.studioName} · ซื้อเมื่อ {thaiDate(item.order.paidAt)} · {item.order.orderNumber} · ดาวน์โหลดแล้ว {item.downloadCount} ครั้ง
              </span>
              <div className="key-row">
                <span className="muted small">License Key</span>
                <code className="mono key">{shown === item.id ? item.licenseKey : mask(item.licenseKey)}</code>
                <button type="button" className="link small" onClick={() => setShown(shown === item.id ? null : item.id)}>{shown === item.id ? "ซ่อน" : "แสดง"}</button>
                <button type="button" className="link small" onClick={() => copy(item.licenseKey)}>คัดลอก</button>
              </div>
              {item.keyRevokedAt && <span className="danger small">คีย์นี้ถูกเพิกถอนโดยผู้ดูแลระบบ จึงดาวน์โหลดไม่ได้</span>}
            </div>
            <button type="button" className="btn btn--primary" disabled={Boolean(item.keyRevokedAt)} onClick={() => download(item)}>
              <DownloadIcon size={18} /> ดาวน์โหลด ({fileSize(item.game.fileSize)})
            </button>
          </div>
        ))
      )}
    </div>
  );
}
