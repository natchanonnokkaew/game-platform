// รันทุกอย่างในเทอร์มินัลเดียว:  npm run dev   (ที่โฟลเดอร์นอกสุดของโปรเจกต์)
// 1) เปิด PostgreSQL ถ้ายังไม่เปิด  2) backend :5000  3) frontend :5173   — กด Ctrl+C เพื่อหยุด backend/frontend
import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const PG_BIN = process.env.PG_BIN ?? "C:\\Users\\natch\\Desktop\\PosgSQL\\bin";
const PG_DATA = process.env.PG_DATA ?? "C:\\Users\\natch\\pgdata";

const color = { db: "\x1b[35m", api: "\x1b[36m", web: "\x1b[32m", orm: "\x1b[34m", sys: "\x1b[33m" };
const log = (tag, msg) => console.log(`${color[tag] ?? ""}[${tag}]\x1b[0m ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: "localhost" });
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
    s.setTimeout(800, () => { s.destroy(); resolve(false); });
  });
}

async function ensurePostgres() {
  if (await portOpen(5432)) return log("db", "PostgreSQL เปิดอยู่แล้ว (5432)");
  const exe = path.join(PG_BIN, "postgres.exe");
  if (!existsSync(exe)) throw new Error(`ไม่พบ ${exe} — แก้ PG_BIN ใน dev.mjs`);
  rmSync(path.join(PG_DATA, "postmaster.pid"), { force: true });
  // เปิดผ่าน PowerShell แบบซ่อนหน้าต่าง: ฐานข้อมูลแยกเป็นอิสระ ไม่ดับเมื่อกด Ctrl+C หรือปิดเทอร์มินัลนี้
  const q = (v) => `'${v.replace(/'/g, "''")}'`;
  spawnSync("powershell", [
    "-NoProfile", "-Command",
    `Start-Process -FilePath ${q(exe)} -ArgumentList '-D', ${q('"' + PG_DATA + '"')} -WindowStyle Hidden -RedirectStandardError ${q(path.join(PG_DATA, "pglog.txt"))}`,
  ], { stdio: "ignore" });
  log("db", "กำลังเปิด PostgreSQL...");
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    if (await portOpen(5432)) return log("db", "PostgreSQL พร้อมแล้ว (5432)");
  }
  throw new Error(`PostgreSQL เปิดไม่ขึ้น — ดู ${path.join(PG_DATA, "pglog.txt")}`);
}

const children = [];
function run(tag, cwd, port, cmd = "npm run dev") {
  const p = spawn(cmd, { cwd: path.join(root, cwd), shell: true, env: process.env });
  children.push(p);
  const pipe = (stream) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) if (l.trim()) log(tag, l);
    });
  };
  pipe(p.stdout); pipe(p.stderr);
  p.on("exit", (code) => log(tag, `หยุดทำงาน (code ${code})`));
  log(tag, `เริ่ม ${cwd} ที่พอร์ต ${port}`);
}

function stopAll() {
  for (const p of children) {
    if (p.exitCode === null) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
  }
  process.exit(0);
}
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);

try {
  await ensurePostgres();
} catch (e) {
  log("sys", `\x1b[31m${e.message}\x1b[0m`);
  process.exit(1);
}

if (await portOpen(5000)) log("api", "backend เปิดอยู่แล้วที่ 5000 — ใช้ตัวเดิม");
else run("api", "backend", 5000);

if (await portOpen(5173)) log("web", "frontend เปิดอยู่แล้วที่ 5173 — ใช้ตัวเดิม");
else run("web", "frontend", 5173);

if (await portOpen(5555)) log("orm", "Prisma Studio เปิดอยู่แล้วที่ 5555 — ใช้ตัวเดิม");
else run("orm", "backend", 5555, "npx prisma studio --port 5555 --browser none");

console.log(`
\x1b[33m────────────────────────────────────────────\x1b[0m
  เว็บ (frontend)      http://localhost:5173
  API (backend)        http://localhost:5000/api/games
  Prisma Studio (ORM)  http://localhost:5555
  กด Ctrl+C เพื่อหยุด (ฐานข้อมูลยังเปิดอยู่)
\x1b[33m────────────────────────────────────────────\x1b[0m
`);
