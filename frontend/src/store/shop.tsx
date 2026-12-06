import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DEV_REQUESTS,
  GAME_REVIEWS,
  GENRES,
  PROFILE,
  SEED_GAMES,
  SEED_ORDERS,
  SEED_USERS,
  type DevRequest,
  type Game,
  type GameReview,
  type OrderRow,
  type PlatformUser,
} from "../data/mock";
import { api, auth } from "../lib/api";

interface BackendGame {
  id: string;
  slug: string;
  title: string;
  description: string;
  priceTHB: number | string;
  status: Game["status"];
  coverUrl: string | null;
  fileSize: number | null;
  publishedAt: string | null;
  categories?: Array<{ name: string }>;
  developer?: { studioName: string } | null;
  avgRating?: number | null;
  reviewCount?: number;
  videoUrl?: string | null;
  screenshots?: Array<{ url: string }>;
  rejectNote?: string | null;
  unitsSold?: number;
}

interface BackendUser {
  id: string;
  email: string;
  displayName: string;
  role: PlatformUser["role"];
  createdAt: string;
  suspendedAt: string | null;
  developerProfile: { id: string; studioName: string; status: string } | null;
  gameCount: number;
  orderCount: number;
}

interface BackendDevRequest {
  id: string;
  studioName: string;
  description: string | null;
  createdAt: string;
  user: { email: string; displayName: string };
}

interface BackendCart {
  items: Array<{ gameId: string }>;
}

interface BackendLibraryItem {
  gameId: string;
  acquiredAt: string;
  downloadCount: number;
  licenseKey: string | null;
  orderNumber: string | null;
  pricePaid: number | string;
}

interface BackendOrder {
  orderNumber: string;
  createdAt: string;
  totalTHB: number | string;
  status: string;
  items: Array<{ gameId: string; game: { title: string } }>;
  payment: { reference: string } | null;
}

/**
 * สถานะกลางของแพลตฟอร์ม — ใช้ร่วมกันทุกหน้า
 *
 * วงจรการทำงาน:
 *   ผู้พัฒนาอัปโหลดเกม (PENDING) → ผู้ดูแลระบบอนุมัติ (APPROVED) → เกมขึ้นร้านค้า
 *   → ผู้ใช้ใส่ตะกร้าและชำระเงิน → ได้ License Key และเกมเข้าคลัง → ดาวน์โหลดได้
 *
 * รายการเกม ตะกร้า คลังเกม และคำสั่งซื้ออ่าน/บันทึกผ่าน backend API
 * ส่วนข้อมูลรีวิว ชุมชน และแดชบอร์ดบางหน้ายังเป็นข้อมูลตัวอย่างในหน่วยความจำ
 */

export interface LibraryEntry {
  gameId: string;
  licenseKey: string;
  acquiredAt: string;
  orderId: string;
  pricePaid: number;
  downloadCount: number;
}

export interface PaidOrder {
  id: string;
  titles: string[];
  total: number;
}

export interface Review extends GameReview {
  id: string;
  gameId: string;
}

/** รีวิวตั้งต้นของเกมที่ขายอยู่แล้ว */
const SEED_REVIEWS: Review[] = Object.entries(GAME_REVIEWS).flatMap(([slug, list]) => {
  const game = SEED_GAMES.find((g) => g.slug === slug);
  return game ? list.map((r, i) => ({ ...r, id: `${slug}-r${i}`, gameId: game.id })) : [];
});

export interface NewGameDraft {
  title: string;
  price: number;
  /** เลือกได้หลายหมวด */
  genres: string[];
  description: string;

  /** ไฟล์จริงที่ผู้พัฒนาเลือก — ส่งขึ้นเซิร์ฟเวอร์เพื่อเก็บถาวร */
  cover?: File | null;
  screenshots?: File[];
  video?: File | null;
  /** ลิงก์คลิปจาก YouTube/Vimeo (ใช้แทนการอัปโหลดไฟล์) */
  videoLink?: string | null;
  gameFile?: File | null;
}

/** ข้อมูลที่ผู้พัฒนาแก้ไขได้ */
export interface GamePatch {
  title?: string;
  price?: number;
  genres?: string[];
  description?: string;
  cover?: File | null;
  screenshots?: File[];
  video?: File | null;
  videoLink?: string | null;
  removeVideo?: boolean;
  gameFile?: File | null;
}

interface ShopValue {
  /* ---- คลังข้อมูลเกม ---- */
  games: Game[];
  approvedGames: Game[];
  pendingGames: Game[];
  gamesByDev: (dev: string) => Game[];
  /** เกมของผู้พัฒนาที่ล็อกอินอยู่ (ทุกสถานะ) */
  myGames: Game[];
  findGame: (slug: string) => Game | undefined;
  submitGame: (draft: NewGameDraft, dev: string) => Promise<Game>;
  updateGame: (id: string, patch: GamePatch) => Promise<void>;
  deleteGame: (id: string) => Promise<void>;
  approveGame: (id: string) => Promise<void>;
  rejectGame: (id: string, note?: string) => Promise<void>;
  /** ดึงรายการเกมจากเซิร์ฟเวอร์ใหม่ */
  refreshGames: () => Promise<void>;

  /* ---- รีวิว ---- */
  reviews: Review[];
  reviewsFor: (gameId: string) => Review[];
  addReview: (gameId: string, stars: number, text: string, author: string, initial: string) => void;
  replyReview: (reviewId: string, studio: string, text: string) => void;

  /* ---- ตะกร้า ---- */
  items: string[];
  count: number;
  has: (gameId: string) => boolean;
  toggle: (gameId: string) => void;
  add: (gameId: string) => void;
  remove: (gameId: string) => void;
  clear: () => void;
  refreshAccountData: (preserveGuestCart?: boolean) => Promise<void>;

  /* ---- รายการที่ต้องการ ---- */
  wishlist: string[];
  inWishlist: (gameId: string) => boolean;
  toggleWishlist: (gameId: string) => void;

  /* ---- คลังเกมและคำสั่งซื้อ ---- */
  library: LibraryEntry[];
  /** คำสั่งซื้อทั้งแพลตฟอร์ม (ผู้ดูแลระบบเห็นทั้งหมด) */
  orders: OrderRow[];
  /** คำสั่งซื้อของผู้ใช้ที่ล็อกอินอยู่ */
  myOrders: OrderRow[];
  owns: (gameId: string) => boolean;
  checkout: (method: "MOCK_CARD" | "MOCK_QR") => Promise<PaidOrder>;
  markDownloaded: (gameId: string) => void;
  /** PAID → FULFILLED */
  fulfillOrder: (id: string) => void;
  /** PENDING → CANCELLED */
  cancelOrder: (id: string) => void;
  /** คืนเงิน: เพิกถอนสิทธิ์ในคลังเกมของผู้ซื้อ และหักยอดขายของผู้พัฒนา */
  refundOrder: (id: string) => void;

  /* ---- ผู้ใช้และผู้พัฒนา (ผู้ดูแลระบบ) ---- */
  users: PlatformUser[];
  setUserStatus: (id: string, status: PlatformUser["status"]) => Promise<void>;
  /** บัญชีนี้ถูกระงับอยู่หรือไม่ (ค้นจากชื่อ) */
  isSuspended: (name: string) => boolean;
  devRequests: DevRequest[];
  approveDevRequest: (id: string) => Promise<void>;
  rejectDevRequest: (id: string) => Promise<void>;

  /* ---- หมวดหมู่เกม ---- */
  categories: string[];
  addCategory: (name: string) => boolean;
  removeCategory: (name: string) => boolean;
}

const ShopContext = createContext<ShopValue | null>(null);

const COLORS = ["#1A2440", "#2A1240", "#13261F", "#253014", "#0F2236", "#14302F", "#2E1A14", "#301528"];
const ACCENTS = ["#FFA94D", "#FF5FA2", "#F5C04A", "#C8F04A", "#6EA8FF", "#5BD4C4", "#FF7A45", "#FF8FC7"];

const today = () =>
  new Date().toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });

/** แปลงเกมจาก backend เป็นรูปแบบที่หน้าเว็บใช้ */
function mapGame(game: BackendGame, index: number): Game {
  return {
    id: game.id,
    slug: game.slug,
    title: game.title,
    genre: game.categories?.[0]?.name ?? "อื่น ๆ",
    genres: game.categories?.map((c) => c.name) ?? [],
    dev: game.developer?.studioName ?? "ไม่ระบุผู้พัฒนา",
    price: Number(game.priceTHB),
    rating: game.avgRating ?? 0,
    reviews: game.reviewCount ?? 0,
    color: COLORS[index % COLORS.length],
    accent: ACCENTS[index % ACCENTS.length],
    coverUrl: game.coverUrl,
    screenshots: game.screenshots?.map((shot) => shot.url) ?? [],
    videoUrl: game.videoUrl ?? null,
    status: game.status,
    sizeMB: game.fileSize ? Math.round(game.fileSize / (1024 * 1024)) : 0,
    releaseDate: game.publishedAt ? new Date(game.publishedAt).toLocaleDateString("th-TH") : "—",
    description: game.description,
    unitsSold: game.unitsSold ?? 0,
    rejectNote: game.rejectNote ?? undefined,
    submittedAt: game.publishedAt ? undefined : today(),
  };
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [games, setGames] = useState<Game[]>(SEED_GAMES);
  /** id เกมของผู้พัฒนาที่ล็อกอินอยู่ (ได้จาก /games/mine/list) */
  const [myGameIds, setMyGameIds] = useState<string[]>([]);

  /**
   * โหลดเกมจากเซิร์ฟเวอร์ใหม่ทั้งหมด
   * /games คืนเฉพาะเกมที่อนุมัติแล้ว จึงต้องดึงเกมของผู้พัฒนาเองและคิวของแอดมินเพิ่ม
   */
  const refreshGames = useCallback(async () => {
    const role = auth.user?.role;
    const [approved, mine, pending] = await Promise.all([
      api<BackendGame[]>("/games").catch(() => [] as BackendGame[]),
      auth.token && role === "DEVELOPER"
        ? api<BackendGame[]>("/games/mine/list").catch(() => [] as BackendGame[])
        : Promise.resolve([] as BackendGame[]),
      auth.token && role === "ADMIN"
        ? api<BackendGame[]>("/admin/games/pending").catch(() => [] as BackendGame[])
        : Promise.resolve([] as BackendGame[]),
    ]);

    const byId = new Map<string, BackendGame>();
    for (const row of [...approved, ...pending, ...mine]) {
      byId.set(row.id, { ...byId.get(row.id), ...row });
    }
    setMyGameIds(mine.map((row) => row.id));
    setGames([...byId.values()].map(mapGame));
  }, []);

  useEffect(() => {
    void refreshGames().catch((error) => console.error("โหลดเกมจาก backend ไม่สำเร็จ:", error));
  }, [refreshGames]);

  /** รายชื่อผู้ใช้และคำขอเปิดบัญชีผู้พัฒนา — เฉพาะผู้ดูแลระบบเท่านั้นที่ดึงได้ */
  const refreshAdminData = useCallback(async () => {
    if (!auth.token || auth.user?.role !== "ADMIN") return;

    const [rows, requests] = await Promise.all([
      api<BackendUser[]>("/admin/users").catch(() => [] as BackendUser[]),
      api<BackendDevRequest[]>("/admin/developers/pending").catch(() => [] as BackendDevRequest[]),
    ]);

    if (rows.length > 0) {
      setUsers(
        rows.map((row) => ({
          id: row.id,
          name: row.developerProfile?.studioName || row.displayName,
          email: row.email,
          role: row.role,
          joined: new Date(row.createdAt).toLocaleDateString("th-TH", { month: "short", year: "numeric" }),
          status: row.suspendedAt ? "SUSPENDED" : "ACTIVE",
          gameCount: row.gameCount,
          orderCount: row.orderCount,
        }))
      );
    }

    setDevRequests(
      requests.map((row) => ({
        id: row.id,
        name: row.studioName,
        email: row.user.email,
        initial: row.studioName.trim().charAt(0).toUpperCase() || "?",
        sent: new Date(row.createdAt).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }),
        note: row.description ?? "สมัครเป็นผู้พัฒนาและรอการอนุมัติ",
      }))
    );
  }, []);

  useEffect(() => {
    void refreshAdminData().catch((error) => console.error("โหลดข้อมูลผู้ดูแลระบบไม่สำเร็จ:", error));
  }, [refreshAdminData]);

  const [items, setItems] = useState<string[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>(SEED_ORDERS);
  const [users, setUsers] = useState<PlatformUser[]>(SEED_USERS);
  const [devRequests, setDevRequests] = useState<DevRequest[]>(DEV_REQUESTS);
  const [categories, setCategories] = useState<string[]>(GENRES.filter((g) => g !== "ทั้งหมด"));
  const localItemsRef = useRef(items);

  useEffect(() => {
    localItemsRef.current = items;
  }, [items]);

  const refreshAccountData = useCallback(async (preserveGuestCart = false) => {
    if (!auth.token) {
      setItems([]);
      setLibrary([]);
      setOrders([]);
      return;
    }

    if (preserveGuestCart && localItemsRef.current.length > 0) {
      await Promise.all(
        localItemsRef.current.map((gameId) =>
          api("/cart", { method: "POST", body: JSON.stringify({ gameId }) })
        )
      );
    }

    const [cart, libraryRows, backendOrders] = await Promise.all([
      api<BackendCart>("/cart"),
      api<BackendLibraryItem[]>("/library"),
      api<BackendOrder[]>("/orders"),
    ]);

    setItems(cart.items.map((item) => item.gameId));
    setLibrary(libraryRows.map((item) => ({
      gameId: item.gameId,
      licenseKey: item.licenseKey ?? "",
      acquiredAt: new Date(item.acquiredAt).toLocaleDateString("th-TH"),
      orderId: item.orderNumber ?? "",
      pricePaid: Number(item.pricePaid),
      downloadCount: item.downloadCount,
    })));
    setOrders(backendOrders.map((order) => ({
      id: order.orderNumber,
      date: new Date(order.createdAt).toLocaleDateString("th-TH"),
      buyer: PROFILE.name,
      items: order.items.map((item) => item.game.title).join(", "),
      gameIds: order.items.map((item) => item.gameId),
      total: Number(order.totalTHB),
      status: (order.status === "FAILED" ? "CANCELLED" : order.status) as OrderRow["status"],
      ref: order.payment?.reference ?? "—",
    })));
  }, []);

  useEffect(() => {
    if (auth.token) {
      void refreshAccountData().catch((error) => console.error("โหลดข้อมูลบัญชีจาก backend ไม่สำเร็จ:", error));
    }
  }, [refreshAccountData]);

  /* ---------- ผู้ใช้ ---------- */

  const suspendedNames = useMemo(
    () => new Set(users.filter((u) => u.status === "SUSPENDED").map((u) => u.name)),
    [users]
  );
  const isSuspended = useCallback((name: string) => suspendedNames.has(name), [suspendedNames]);

  const setUserStatus = useCallback(
    async (id: string, status: PlatformUser["status"]) => {
      await api(`/admin/users/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ suspended: status === "SUSPENDED" }),
      });
      setUsers((prev) => prev.map((u) => (u.id === id && u.role !== "ADMIN" ? { ...u, status } : u)));
      await refreshGames();
    },
    [refreshGames]
  );

  const approveDevRequest = useCallback(
    async (id: string) => {
      await api(`/admin/developers/${id}/review`, { method: "PATCH", body: JSON.stringify({ approve: true }) });
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  const rejectDevRequest = useCallback(
    async (id: string) => {
      await api(`/admin/developers/${id}/review`, { method: "PATCH", body: JSON.stringify({ approve: false }) });
      await refreshAdminData();
    },
    [refreshAdminData]
  );

  /* ---------- หมวดหมู่ ---------- */

  const addCategory = useCallback(
    (name: string) => {
      const n = name.trim();
      if (!n || n === "ทั้งหมด" || categories.includes(n)) return false;
      setCategories((prev) => [...prev, n]);
      return true;
    },
    [categories]
  );
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS);

  /* ---------- คลังข้อมูลเกม ---------- */

  /** เกมที่ขายอยู่หน้าร้าน = อนุมัติแล้ว และบัญชีผู้พัฒนาไม่ถูกระงับ */
  const approvedGames = useMemo(
    () => games.filter((g) => g.status === "APPROVED" && !suspendedNames.has(g.dev)),
    [games, suspendedNames]
  );
  const pendingGames = useMemo(() => games.filter((g) => g.status === "PENDING"), [games]);

  /** ลบได้เฉพาะหมวดที่ไม่มีเกมใช้อยู่ */
  const removeCategory = useCallback(
    (name: string) => {
      if (games.some((g) => g.genre === name)) return false;
      setCategories((prev) => prev.filter((c) => c !== name));
      return true;
    },
    [games]
  );

  const gamesByDev = useCallback((dev: string) => games.filter((g) => g.dev === dev), [games]);
  const findGame = useCallback((slug: string) => games.find((g) => g.slug === slug), [games]);
  const myGames = useMemo(() => games.filter((g) => myGameIds.includes(g.id)), [games, myGameIds]);

  /** ผู้พัฒนาส่งเกมใหม่ — เข้าคิวรอผู้ดูแลระบบตรวจสอบ */
  /** รวมข้อมูลเกม + ไฟล์เป็น FormData เพื่อส่งขึ้นเซิร์ฟเวอร์ */
  function gameFormData(data: NewGameDraft | GamePatch) {
    const form = new FormData();
    if (data.title !== undefined) form.append("title", data.title.trim());
    if (data.description !== undefined) form.append("description", data.description.trim());
    if (data.price !== undefined) form.append("priceTHB", String(data.price));
    for (const genre of data.genres ?? []) form.append("genres", genre);
    if (data.cover) form.append("cover", data.cover);
    if (data.video) form.append("video", data.video);
    else if (data.videoLink) form.append("videoLink", data.videoLink);
    if ("removeVideo" in data && data.removeVideo) form.append("removeVideo", "true");
    if (data.gameFile) form.append("gameFile", data.gameFile);
    for (const shot of data.screenshots ?? []) form.append("screenshots", shot);
    return form;
  }

  /** ส่งเกมใหม่เข้าคิวตรวจสอบ — เก็บลงฐานข้อมูลจริง รีเฟรชแล้วไม่หาย */
  const submitGame = useCallback(
    async (draft: NewGameDraft, _dev: string) => {
      const created = await api<BackendGame>("/games", { method: "POST", body: gameFormData(draft) });
      await refreshGames();
      return mapGame(created, games.length);
    },
    [refreshGames, games.length]
  );

  const updateGame = useCallback(
    async (id: string, patch: GamePatch) => {
      await api<BackendGame>(`/games/${id}`, { method: "PATCH", body: gameFormData(patch) });
      await refreshGames();
    },
    [refreshGames]
  );

  const deleteGame = useCallback(
    async (id: string) => {
      await api<void>(`/games/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((x) => x !== id));
      setWishlist((prev) => prev.filter((x) => x !== id));
      await refreshGames();
    },
    [refreshGames]
  );

  const approveGame = useCallback(
    async (id: string) => {
      await api(`/admin/games/${id}/review`, { method: "PATCH", body: JSON.stringify({ approve: true }) });
      await refreshGames();
    },
    [refreshGames]
  );

  const rejectGame = useCallback(
    async (id: string, note = "ไม่ผ่านเกณฑ์การตรวจสอบ") => {
      await api(`/admin/games/${id}/review`, { method: "PATCH", body: JSON.stringify({ approve: false, note }) });
      await refreshGames();
    },
    [refreshGames]
  );

  /* ---------- รีวิว ---------- */

  const reviewsFor = useCallback(
    (gameId: string) => reviews.filter((r) => r.gameId === gameId),
    [reviews]
  );

  const addReview = useCallback(
    (gameId: string, stars: number, text: string, author: string, initial: string) => {
      setReviews((prev) => [
        {
          id: `rv${Date.now()}`,
          gameId,
          author,
          initial,
          avatarColor: "#3B5A9A",
          stars,
          text,
          meta: "เพิ่งเขียนเมื่อสักครู่",
        },
        ...prev,
      ]);
    },
    []
  );

  const replyReview = useCallback((reviewId: string, studio: string, text: string) => {
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, devReply: { studio, text } } : r))
    );
  }, []);

  /* ---------- ตะกร้า ---------- */

  const has = useCallback((id: string) => items.includes(id), [items]);
  const add = useCallback((id: string) => {
    setItems((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (auth.token) {
      void api("/cart", { method: "POST", body: JSON.stringify({ gameId: id }) })
        .catch((error) => console.error("บันทึกตะกร้าไม่สำเร็จ:", error));
    }
  }, []);
  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((x) => x !== id));
    if (auth.token) {
      void api(`/cart/${encodeURIComponent(id)}`, { method: "DELETE" })
        .catch((error) => console.error("นำเกมออกจากตะกร้าไม่สำเร็จ:", error));
    }
  }, []);
  const toggle = useCallback((id: string) => {
    if (items.includes(id)) remove(id);
    else add(id);
  }, [items, add, remove]);
  const clear = useCallback(() => {
    const previousItems = items;
    setItems([]);
    if (auth.token) {
      void Promise.all(previousItems.map((id) => api(`/cart/${encodeURIComponent(id)}`, { method: "DELETE" })))
        .catch((error) => console.error("ล้างตะกร้าไม่สำเร็จ:", error));
    }
  }, [items]);

  /* ---------- รายการที่ต้องการ ---------- */

  const inWishlist = useCallback((id: string) => wishlist.includes(id), [wishlist]);
  const toggleWishlist = useCallback((id: string) => {
    setWishlist((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  /* ---------- คลังเกม ---------- */

  const owns = useCallback((id: string) => library.some((e) => e.gameId === id), [library]);

  /** ส่งตะกร้าไป backend ให้บันทึกคำสั่งซื้อ การชำระเงิน และสิทธิ์เกมใน transaction */
  const checkout = useCallback(async (method: "MOCK_CARD" | "MOCK_QR"): Promise<PaidOrder> => {
    if (!auth.token) throw new Error("กรุณาเข้าสู่ระบบก่อนชำระเงิน");
    if (suspendedNames.has(PROFILE.name)) throw new Error("บัญชีของคุณถูกระงับ จึงชำระเงินไม่ได้");
    const buying = approvedGames.filter((g) => items.includes(g.id) && !library.some((e) => e.gameId === g.id));
    if (buying.length === 0) throw new Error("ไม่พบเกมที่พร้อมชำระเงินในตะกร้า");

    // ใช้ราคาและรายการจากฐานข้อมูลฝั่ง server; ไม่ส่งข้อมูลบัตรจากหน้าเว็บ
    await Promise.all(
      buying.map((game) => api("/cart", { method: "POST", body: JSON.stringify({ gameId: game.id }) }))
    );
    const order = await api<BackendOrder>("/orders/checkout", {
      method: "POST",
      body: JSON.stringify({ method }),
    });
    await refreshAccountData();
    setWishlist((prev) => prev.filter((x) => !buying.some((b) => b.id === x)));

    return {
      id: order.orderNumber,
      titles: order.items.map((item) => item.game.title),
      total: Number(order.totalTHB),
    };
  }, [approvedGames, items, library, suspendedNames, refreshAccountData]);

  const myOrders = useMemo(() => orders.filter((o) => o.buyer === PROFILE.name), [orders]);

  const setOrderStatus = (id: string, from: OrderRow["status"][], to: OrderRow["status"]) => {
    setOrders((prev) => prev.map((o) => (o.id === id && from.includes(o.status) ? { ...o, status: to } : o)));
  };

  const fulfillOrder = useCallback((id: string) => {
    setOrderStatus(id, ["PAID"], "FULFILLED");
  }, []);

  const cancelOrder = useCallback((id: string) => {
    setOrderStatus(id, ["PENDING"], "CANCELLED");
  }, []);

  const refundOrder = useCallback(
    (id: string) => {
      const order = orders.find((o) => o.id === id);
      if (!order || (order.status !== "FULFILLED" && order.status !== "PAID")) return;
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: "REFUNDED" as const } : o)));
      // เพิกถอนสิทธิ์ (License Key) ที่ออกให้จากคำสั่งซื้อนี้
      setLibrary((prev) => prev.filter((e) => e.orderId !== id));
      // หักยอดขายของผู้พัฒนาออก
      setGames((prev) =>
        prev.map((g) =>
          order.gameIds.includes(g.id) ? { ...g, unitsSold: Math.max(0, g.unitsSold - 1) } : g
        )
      );
    },
    [orders]
  );

  const markDownloaded = useCallback((gameId: string) => {
    setLibrary((prev) =>
      prev.map((e) => (e.gameId === gameId ? { ...e, downloadCount: e.downloadCount + 1 } : e))
    );
  }, []);

  /** จำนวนในตะกร้า นับเฉพาะเกมที่ยังขายอยู่และยังไม่มีในคลัง */
  const cartCount = useMemo(
    () => items.filter((id) => approvedGames.some((g) => g.id === id) && !library.some((e) => e.gameId === id)).length,
    [items, approvedGames, library]
  );

  const value = useMemo<ShopValue>(
    () => ({
      games, approvedGames, pendingGames, gamesByDev, myGames, findGame, refreshGames,
      submitGame, updateGame, deleteGame, approveGame, rejectGame,
      reviews, reviewsFor, addReview, replyReview,
      items, count: cartCount, has, toggle, add, remove, clear,
      refreshAccountData,
      wishlist, inWishlist, toggleWishlist,
      library, orders, myOrders, owns, checkout, markDownloaded, fulfillOrder, cancelOrder, refundOrder,
      users, setUserStatus, isSuspended, devRequests, approveDevRequest, rejectDevRequest,
      categories, addCategory, removeCategory,
    }),
    [
      games, approvedGames, pendingGames, gamesByDev, myGames, findGame, refreshGames,
      submitGame, updateGame, deleteGame, approveGame, rejectGame,
      reviews, reviewsFor, addReview, replyReview,
      items, cartCount, has, toggle, add, remove, clear,
      refreshAccountData,
      wishlist, inWishlist, toggleWishlist,
      library, orders, myOrders, owns, checkout, markDownloaded, fulfillOrder, cancelOrder, refundOrder,
      users, setUserStatus, isSuspended, devRequests, approveDevRequest, rejectDevRequest,
      categories, addCategory, removeCategory,
    ]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopValue {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error("useShop ต้องอยู่ภายใน <ShopProvider>");
  return ctx;
}
