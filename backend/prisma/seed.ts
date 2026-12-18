import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { Prisma, PrismaClient } from "@prisma/client";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const prisma = new PrismaClient();

/**
 * ข้อมูลตั้งต้นสำหรับทดสอบ — รันด้วย: npm run seed
 * ทุกบัญชีใช้รหัสผ่าน password123 (ใช้ในเครื่องตัวเองเท่านั้น)
 *
 * สร้าง: หมวดหมู่ 8 หมวด · บัญชี 5 บัญชี (ผู้ดูแล ผู้เล่น ผู้พัฒนา 2 ราย ผู้พัฒนารออนุมัติ)
 *        เกมตัวอย่าง 12 เกม (วางขาย 10 รอตรวจ 2) พร้อมรูปปก SVG และไฟล์เกมทดสอบ .zip ขนาดเล็ก
 */

const uploadRoot = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
const publicDir = path.join(uploadRoot, "public");
const privateDir = path.join(uploadRoot, "private");
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(privateDir, { recursive: true });

const CATEGORIES = [
  ["แอ็กชัน", "action"],
  ["ผจญภัย", "adventure"],
  ["สวมบทบาท (RPG)", "rpg"],
  ["ปริศนา", "puzzle"],
  ["จำลองสถานการณ์", "simulation"],
  ["กลยุทธ์", "strategy"],
  ["แข่งรถและกีฬา", "racing-sports"],
  ["อินดี้", "indie"],
] as const;

type Seed = { slug: string; title: string; cat: string; price: string; dev: "a" | "b"; desc: string; pending?: boolean };

const GAMES: Seed[] = [
  { slug: "neon-runner", title: "Neon Runner", cat: "action", price: "199.00", dev: "a", desc: "วิ่งหลบสิ่งกีดขวางบนถนนนีออนยามค่ำคืน ยิ่งวิ่งไกลยิ่งเร็วขึ้นเรื่อย ๆ" },
  { slug: "temple-of-dawn", title: "Temple of Dawn", cat: "adventure", price: "349.50", dev: "a", desc: "สำรวจวัดโบราณริมแม่น้ำ ไขกลไกลับและตามหาตำนานที่หายไป" },
  { slug: "siam-chronicles", title: "Siam Chronicles", cat: "rpg", price: "459.00", dev: "b", desc: "เกมสวมบทบาทแนวแฟนตาซีที่ได้แรงบันดาลใจจากวรรณคดีไทย" },
  { slug: "block-logic", title: "Block Logic", cat: "puzzle", price: "89.00", dev: "b", desc: "เกมปริศนาเลื่อนบล็อก 120 ด่าน เหมาะกับการเล่นสั้น ๆ" },
  { slug: "rice-farm-life", title: "Rice Farm Life", cat: "simulation", price: "259.00", dev: "a", desc: "บริหารนาข้าวของตัวเอง ปลูก เก็บเกี่ยว และขายผลผลิตในตลาดชุมชน" },
  { slug: "kingdom-tactics", title: "Kingdom Tactics", cat: "strategy", price: "299.25", dev: "b", desc: "วางแผนการรบแบบผลัดกันเดินบนแผนที่ตาราง" },
  { slug: "bangkok-drift", title: "Bangkok Drift", cat: "racing-sports", price: "599.00", dev: "a", desc: "แข่งรถดริฟต์บนถนนจำลองของกรุงเทพฯ ทั้งกลางวันและกลางคืน" },
  { slug: "tiny-garden", title: "Tiny Garden", cat: "indie", price: "49.00", dev: "b", desc: "เกมแต่งสวนเล็ก ๆ บรรยากาศผ่อนคลาย" },
  { slug: "star-courier", title: "Star Courier", cat: "action", price: "129.75", dev: "a", desc: "ขับยานส่งพัสดุข้ามดาว หลบอุกกาบาตและโจรอวกาศ" },
  { slug: "mystery-market", title: "Mystery Market", cat: "puzzle", price: "159.00", dev: "b", desc: "ไขคดีลึกลับในตลาดน้ำจากเบาะแสที่ซ่อนอยู่" },
  { slug: "ocean-keeper", title: "Ocean Keeper", cat: "simulation", price: "219.00", dev: "a", desc: "ดูแลแนวปะการังและสัตว์ทะเลให้กลับมาสมบูรณ์", pending: true },
  { slug: "sky-lantern", title: "Sky Lantern", cat: "indie", price: "79.50", dev: "b", desc: "ปล่อยโคมลอยผ่านด่านต่าง ๆ ในคืนเทศกาล", pending: true },
];

const PALETTE = [
  ["#1A2440", "#FFA94D"], ["#2A1240", "#FF5FA2"], ["#13261F", "#5BD49A"], ["#253014", "#C8F04A"],
  ["#0F2236", "#6EA8FF"], ["#14302F", "#5BD4C4"], ["#2E1A14", "#FF7A45"], ["#301528", "#FF8FC7"],
];

/** รูปปกแบบ SVG (ไม่ต้องใช้ไฟล์รูปจริง) */
function coverSvg(title: string, i: number) {
  const [bg, accent] = PALETTE[i % PALETTE.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#0a1324"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#g)"/>
<circle cx="${420 - (i % 4) * 60}" cy="${260 + (i % 3) * 40}" r="170" fill="${accent}" opacity="0.18"/>
<circle cx="${180 + (i % 5) * 40}" cy="520" r="90" fill="${accent}" opacity="0.28"/>
<rect x="40" y="610" width="520" height="4" fill="${accent}"/>
<text x="40" y="690" font-family="Arial, sans-serif" font-size="54" font-weight="700" fill="#eceef2">${title}</text>
<text x="40" y="740" font-family="Arial, sans-serif" font-size="22" fill="${accent}">HAFTSTAR GAME · SAMPLE</text>
</svg>`;
}

/* ---------- ไฟล์เกมทดสอบ: zip แบบไม่บีบอัด ที่มี README และหน้าเกม HTML เล็ก ๆ ---------- */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(files: Array<[string, string]>) {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text, "utf8");
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6);
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBuf.length, 26);
    local.push(head, nameBuf, data);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt32LE(crc, 16); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28); dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBuf, end]);
}

function sampleGame(title: string) {
  return zip([
    ["README.txt", `${title}\nไฟล์เกมตัวอย่างสำหรับทดสอบการดาวน์โหลดใน HAFTSTAR GAME เท่านั้น\nเปิด index.html ด้วยเว็บเบราว์เซอร์เพื่อทดลอง\n\nโปรแกรมนี้มีลิขสิทธิ์ ห้ามทำซ้ำ ดัดแปลง หรือเผยแพร่โดยไม่ได้รับอนุญาต`],
    ["index.html", `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="background:#0a1324;color:#eceef2;font-family:sans-serif;text-align:center;padding-top:20vh"><h1>${title}</h1><p>เกมตัวอย่าง — คลิกเพื่อเก็บคะแนน</p><button id="b" style="font-size:24px;padding:12px 24px">คะแนน: 0</button><script>let s=0;b.onclick=()=>b.textContent='คะแนน: '+(++s)</script></body>`],
  ]);
}

async function main() {
  const passwordHash = await bcrypt.hash("password123", 12);
  const verified = new Date();

  const catId = new Map<string, string>();
  for (const [name, slug] of CATEGORIES) {
    const c = await prisma.category.upsert({ where: { slug }, create: { name, slug }, update: { name } });
    catId.set(slug, c.id);
  }

  const account = (email: string, data: Omit<Prisma.UserCreateInput, "email" | "passwordHash">) =>
    prisma.user.upsert({
      where: { email },
      create: { email, passwordHash, emailVerifiedAt: verified, ...data },
      update: {},
    });

  await account("admin@example.com", { displayName: "ผู้ดูแลระบบ", role: "ADMIN" });
  await account("player@example.com", { displayName: "ผู้เล่นทดสอบ", role: "PLAYER" });
  const devA = await account("dev@example.com", { displayName: "นักพัฒนาทดสอบ", role: "DEVELOPER", studioName: "RSU Indie Studio", devStatus: "APPROVED" });
  const devB = await account("dev2@example.com", { displayName: "ลมเหนือ สตูดิโอ", role: "DEVELOPER", studioName: "Northwind Games", devStatus: "APPROVED" });
  await account("newdev@example.com", { displayName: "ผู้พัฒนารายใหม่", role: "DEVELOPER", studioName: "Fresh Pixel", devStatus: "PENDING" });

  for (const [i, g] of GAMES.entries()) {
    const cover = `seed-${g.slug}.svg`;
    const file = `seed-${g.slug}.zip`;
    fs.writeFileSync(path.join(publicDir, cover), coverSvg(g.title, i));
    const zipped = sampleGame(g.title);
    fs.writeFileSync(path.join(privateDir, file), zipped);

    await prisma.game.upsert({
      where: { slug: g.slug },
      create: {
        slug: g.slug,
        title: g.title,
        description: g.desc,
        price: new Prisma.Decimal(g.price),
        categoryId: catId.get(g.cat)!,
        developerId: (g.dev === "a" ? devA : devB).id,
        coverUrl: `/uploads/${cover}`,
        screenshots: [],
        fileKey: file,
        fileName: `${g.slug}-sample.zip`,
        fileSize: zipped.length,
        status: g.pending ? "PENDING" : "APPROVED",
        publishedAt: g.pending ? null : new Date(Date.now() - i * 86_400_000),
      },
      update: {},
    });
  }

  console.log("เพิ่มข้อมูลตั้งต้นเรียบร้อย: 8 หมวด · 5 บัญชี · 12 เกม (รหัสผ่านทุกบัญชี: password123)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
