import { useEffect, useState, type FormEvent } from "react";
import type { Game } from "../data/mock";
import { UploadIcon } from "./icons";
import GenrePicker from "./GenrePicker";
import { useShop } from "../store/shop";

const MAX_FILE_MB = 200;
const MAX_SHOTS = 5;

/** หน้าต่างแก้ไขข้อมูลเกมของผู้พัฒนา */
export default function GameEditor({ game, onClose }: { game: Game; onClose: () => void }) {
  const shop = useShop();

  const [title, setTitle] = useState(game.title);
  const [price, setPrice] = useState(String(game.price));
  const [genres, setGenres] = useState<string[]>(game.genres?.length ? game.genres : [game.genre]);
  const [description, setDescription] = useState(game.description);
  // ไฟล์ใหม่ที่เลือก (ถ้าไม่เลือก = ใช้ของเดิมในฐานข้อมูล)
  const [cover, setCover] = useState<File | null>(null);
  const [shots, setShots] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [gameFile, setGameFile] = useState<File | null>(null);
  const [videoLink, setVideoLink] = useState(game.videoUrl && !game.videoUrl.startsWith("/uploads") ? game.videoUrl : "");
  const [removeVideo, setRemoveVideo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // ปิดหน้าต่างด้วยปุ่ม Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const priceNum = Number(price);

    if (!title.trim()) return setError("กรุณากรอกชื่อเกม");
    if (!description.trim()) return setError("กรุณากรอกคำอธิบายเกม");
    if (genres.length === 0) return setError("กรุณาเลือกประเภทเกมอย่างน้อย 1 หมวด");
    if (!Number.isFinite(priceNum) || priceNum < 0) return setError("ราคาต้องเป็นตัวเลขไม่ติดลบ");
    if (gameFile && gameFile.size > MAX_FILE_MB * 1024 * 1024) {
      return setError(`ไฟล์เกมต้องไม่เกิน ${MAX_FILE_MB} MB`);
    }

    setError(null);
    setBusy(true);
    try {
      await shop.updateGame(game.id, {
        title: title.trim(),
        price: priceNum,
        genres,
        description: description.trim(),
        cover,
        screenshots: shots,
        video,
        videoLink: video ? null : videoLink.trim() || null,
        removeVideo,
        gameFile,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await shop.deleteGame(game.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบเกมไม่สำเร็จ");
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div className="modal__head">
          <div>
            <h2 id="editor-title" style={{ fontSize: 22, fontWeight: 600 }}>
              แก้ไขเกม
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              {game.status === "REJECTED"
                ? "แก้ไขแล้วเกมจะถูกส่งกลับเข้าคิวรอตรวจสอบอีกครั้ง"
                : game.status === "APPROVED"
                  ? "เกมเผยแพร่อยู่แล้ว การแก้ไขจะมีผลทันที"
                  : "เกมอยู่ระหว่างรอตรวจสอบ"}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="ปิดหน้าต่าง" onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} className="modal__body">
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: "2 1 220px" }}>
              <label htmlFor="ed-title">ชื่อเกม</label>
              <input id="ed-title" value={title} onChange={(e) => { setTitle(e.target.value); setError(null); }} />
            </div>
            <div className="field" style={{ flex: "1 1 120px" }}>
              <label htmlFor="ed-price">ราคา (บาท)</label>
              <input id="ed-price" type="number" min={0} value={price} onChange={(e) => { setPrice(e.target.value); setError(null); }} />
            </div>

          </div>

          <GenrePicker id="ed-genre" value={genres} onChange={setGenres} />

          <div className="field">
            <label htmlFor="ed-desc">คำอธิบาย</label>
            <textarea id="ed-desc" rows={4} value={description} onChange={(e) => { setDescription(e.target.value); setError(null); }} />
          </div>

          {/* ---------- รูปปก ---------- */}
          <div className="field">
            <label htmlFor="ed-cover">รูปปกเกม</label>
            <div className="row" style={{ gap: 14 }}>
              <span className="media-thumb" style={{ width: 128, height: 80 }}>
                {cover ? (
                  <img src={URL.createObjectURL(cover)} alt="รูปปกใหม่ที่เลือก" />
                ) : game.coverUrl ? (
                  <img src={game.coverUrl} alt="รูปปกปัจจุบัน" />
                ) : (
                  <span className="muted" style={{ fontSize: 12 }}>
                    ยังไม่มีรูป
                  </span>
                )}
              </span>
              <div style={{ flex: 1, minWidth: 180, display: "flex", flexDirection: "column", gap: 6 }}>
                <input
                  id="ed-cover"
                  type="file"
                  accept="image/*"
                  style={{ paddingTop: 11 }}
                  onChange={(e) => setCover(e.target.files?.[0] ?? null)}
                />
                <span className="field__hint">เลือกไฟล์ใหม่เพื่อเปลี่ยนรูปปก ไม่เลือก = ใช้รูปเดิม</span>
              </div>
            </div>
          </div>

          {/* ---------- ภาพหน้าจอ ---------- */}
          <div className="field">
            <label htmlFor="ed-shots">ภาพหน้าจอ (สูงสุด {MAX_SHOTS} ภาพ)</label>
            {game.screenshots.length > 0 && shots.length === 0 && (
              <div className="row" style={{ gap: 10 }}>
                {game.screenshots.map((url, i) => (
                  <span key={url} className="media-thumb" style={{ width: 104, height: 64 }}>
                    <img src={url} alt={`ภาพหน้าจอที่ ${i + 1}`} />
                  </span>
                ))}
              </div>
            )}
            <input
              id="ed-shots"
              type="file"
              accept="image/*"
              multiple
              style={{ paddingTop: 11 }}
              onChange={(e) => setShots(Array.from(e.target.files ?? []).slice(0, MAX_SHOTS))}
            />
            <span className="field__hint">
              {shots.length > 0
                ? `เลือกใหม่ ${shots.length} ภาพ — จะแทนที่ภาพเดิมทั้งหมด`
                : "เลือกไฟล์ใหม่เพื่อแทนที่ภาพเดิมทั้งชุด ไม่เลือก = ใช้ของเดิม"}
            </span>
          </div>

          {/* ---------- คลิปวิดีโอ ---------- */}
          <div className="field">
            <label htmlFor="ed-video">คลิปวิดีโอแนะนำเกม</label>
            <input
              id="ed-video"
              type="url"
              placeholder="วางลิงก์ YouTube หรือ Vimeo"
              value={videoLink}
              onChange={(e) => { setVideoLink(e.target.value); setRemoveVideo(false); }}
            />
            <div className="row" style={{ gap: 10, alignItems: "center" }}>
              <label className="btn btn--secondary btn--sm" style={{ cursor: "pointer" }}>
                {video ? `เลือกแล้ว · ${video.name}` : "หรืออัปโหลดไฟล์วิดีโอ"}
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  onChange={(e) => { setVideo(e.target.files?.[0] ?? null); setRemoveVideo(false); }}
                />
              </label>
              {(game.videoUrl || video || videoLink) && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => { setVideo(null); setVideoLink(""); setRemoveVideo(true); }}
                >
                  นำคลิปออก
                </button>
              )}
              {removeVideo && <span className="muted" style={{ fontSize: 13 }}>จะลบคลิปเมื่อกดบันทึก</span>}
            </div>
          </div>

          {/* ---------- ไฟล์เกม ---------- */}
          <div className="field">
            <label htmlFor="ed-file">ไฟล์เกม (.zip)</label>
            <label className="dropzone">
              <UploadIcon size={24} />
              <b>
                {gameFile
                  ? `เลือกไฟล์ใหม่ · ${gameFile.name}`
                  : game.sizeMB > 0
                    ? `มีไฟล์แล้ว · ${game.sizeMB} MB`
                    : "ยังไม่มีไฟล์เกม — ใส่ทีหลังได้"}
              </b>
              <span className="muted" style={{ fontSize: 13 }}>
                ขนาดไม่เกิน {MAX_FILE_MB} MB · เก็บบนเซิร์ฟเวอร์ (ตอน deploy ย้ายไป AWS S3)
              </span>
              <input
                id="ed-file"
                type="file"
                accept=".zip"
                className="sr-only"
                onChange={(e) => { setGameFile(e.target.files?.[0] ?? null); setError(null); }}
              />
            </label>
          </div>


          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger-fg)", fontSize: 14 }}>
              {error}
            </p>
          )}
        </form>

        <div className="modal__foot">
          {confirmDelete ? (
            <div className="row row--between" style={{ width: "100%", gap: 12 }}>
              <span style={{ color: "var(--danger-fg)", fontSize: 14 }}>
                ลบ “{game.title}” ถาวร? ผู้ที่ซื้อไปแล้วจะไม่เห็นเกมนี้ในคลังอีก
              </span>
              <span className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmDelete(false)}>
                  ยกเลิก
                </button>
                <button type="button" className="btn btn--danger btn--sm" disabled={busy} onClick={() => void handleDelete()}>
                  {busy ? "กำลังลบ…" : "ยืนยันลบเกม"}
                </button>
              </span>
            </div>
          ) : (
            <div className="row row--between" style={{ width: "100%", gap: 12 }}>
              <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmDelete(true)}>
                ลบเกมนี้
              </button>
              <span className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                <button type="button" className="btn btn--secondary" onClick={onClose}>
                  ยกเลิก
                </button>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={handleSave}>
                  {busy ? "กำลังบันทึก…" : "บันทึกการเปลี่ยนแปลง"}
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
