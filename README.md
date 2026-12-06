# ระบบแพลตฟอร์มจำหน่ายและจัดการเกมดิจิทัล

Digital Game Sales and Management Platform System
ปริญญานิพนธ์ สาขาวิศวกรรมคอมพิวเตอร์ วิทยาลัยวิศวกรรมศาสตร์ มหาวิทยาลัยรังสิต ปีการศึกษา 2569

- ณัฐชนน นกแก้ว (6602034)
- สุวิจักขณ์ ศรีโชคไพศาล (6610568)

อาจารย์ที่ปรึกษา: อาจารย์จิรวุฒิ สินธุวณิชเศรษฐ์

## เทคโนโลยีที่ใช้

| ส่วน | เทคโนโลยี |
| --- | --- |
| Frontend | React 18 + TypeScript + Vite + React Router |
| Backend | Node.js + Express + TypeScript |
| ฐานข้อมูล | PostgreSQL + Prisma ORM |
| ยืนยันตัวตน | JWT + bcrypt |
| Deploy | Vercel (frontend), Railway + AWS S3 (backend) |

## สิ่งที่ต้องติดตั้งก่อน

1. [Node.js LTS](https://nodejs.org) — เช็กด้วย `node -v`
2. [Git](https://git-scm.com)
3. [PostgreSQL](https://www.postgresql.org/download/windows/) — จดรหัสผ่านของ user `postgres` ไว้
4. [Visual Studio Code](https://code.visualstudio.com) — เปิดโปรเจกต์แล้วกดติดตั้ง extension ที่แนะนำ

## วิธีรันครั้งแรก

```bash
git clone https://github.com/Frostbitzilla/Game_Edit.git
cd Game_Edit
```

### 1. ฐานข้อมูล

สร้างฐานข้อมูลชื่อ `gameplatform` ใน pgAdmin หรือสั่ง:

```bash
psql -U postgres -c "CREATE DATABASE gameplatform;"
```

### 2. Backend

```bash
cd backend
npm install
copy .env.example .env      # macOS/Linux ใช้: cp .env.example .env
# แก้ .env ใส่รหัสผ่าน Postgres ของเครื่องตัวเอง และตั้ง JWT_SECRET
npx prisma migrate deploy
npm run seed                # ข้อมูลทดสอบ (รหัสผ่านทุกบัญชี: password123)
npm run dev                 # http://localhost:5000
```

คำสั่ง migration จะสร้างตารางทั้งหมด รวมถึงตารางสำหรับโทเคนรีเซ็ตรหัสผ่าน ตาม migration ที่อยู่ใน repository แล้ว

#### ตั้งค่าอีเมลรีเซ็ตรหัสผ่าน (ไม่บังคับ)

หากต้องการให้ส่งอีเมลรีเซ็ตรหัสผ่านได้ ให้สร้างไฟล์ `backend/.env.local` และใส่ค่าบัญชี SMTP ของตัวเอง ไฟล์นี้ถูก ignore โดย Git อยู่แล้ว:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=อีเมลผู้ส่ง
SMTP_PASS=รหัสผ่านแอปของอีเมล
SMTP_FROM=ชื่อร้าน <อีเมลผู้ส่ง>
```

อย่า commit หรือส่งไฟล์ `.env` / `.env.local` ให้ใช้ค่าของแต่ละเครื่องเอง

วิธีเอารหัสผ่านแอปของ Gmail: เปิด [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (ต้องเปิด 2-Step Verification ก่อน) ตั้งชื่อแอปอะไรก็ได้ แล้วเอารหัส 16 ตัวที่ได้มาใส่ `SMTP_PASS` โดยไม่ต้องเว้นวรรค

ถ้ายังไม่อยากตั้ง SMTP ตอนพัฒนา ให้ใส่ `AUTH_DEV_SHOW_CODE=true` ใน `.env` ระบบจะพิมพ์รหัสยืนยัน 6 หลักลง console ของ backend แทนการส่งอีเมลจริง (ห้ามเปิดค่านี้บนเครื่องจริง) ส่วนลิงก์ลืมรหัสผ่านยังต้องใช้ SMTP เท่านั้น

### 3. Frontend (เปิด terminal ใหม่อีกอัน)

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Frontend จะส่งคำขอ `/api` ไปยัง backend ที่ `http://localhost:5000` ดังนั้นให้เปิด backend และ frontend ค้างไว้คนละ Terminal ระหว่างทดสอบ

## การยืนยันอีเมล

อีเมลที่ใช้สมัครต้องเป็นอีเมลที่ใช้งานได้จริง ระบบตรวจ 3 ชั้น

1. รูปแบบอีเมล และกันโดเมนตัวอย่าง เช่น `example.com`
2. กันอีเมลชั่วคราว (ใช้แล้วทิ้ง) เช่น `mailinator.com`, `temp-mail.org` — รายชื่ออยู่ใน `backend/src/lib/emailCheck.ts`
3. ตรวจ DNS MX ว่าโดเมนนั้นมีเซิร์ฟเวอร์รับอีเมลอยู่จริง

จากนั้นระบบส่งรหัส 6 หลักไปที่อีเมลนั้น ผู้สมัครต้องกรอกรหัสให้ถูกจึงจะใช้งานบัญชีได้ — บัญชีที่ยังไม่ยืนยันจะล็อกอินไม่ได้ (API ตอบ 403 พร้อม `code: "EMAIL_NOT_VERIFIED"`)

| เรื่อง | ค่า |
| --- | --- |
| อายุรหัส | 15 นาที ใช้ได้ครั้งเดียว |
| กรอกผิดได้ | 5 ครั้งต่อรหัสหนึ่งชุด |
| ขอรหัสใหม่ | เว้นอย่างน้อย 60 วินาที |
| เก็บในฐานข้อมูล | ตาราง `EmailVerification` เก็บเฉพาะ bcrypt hash ของรหัส |

การเปลี่ยนอีเมลใช้กลไกเดียวกัน ต้องกรอกรหัสผ่านปัจจุบันก่อน แล้วระบบส่งรหัสไปที่อีเมลใหม่ อีเมลในบัญชีจะเปลี่ยนก็ต่อเมื่อยืนยันรหัสสำเร็จ และระบบจะแจ้งเตือนไปที่อีเมลเดิมด้วย

หน้าที่เกี่ยวข้องฝั่ง frontend: `/verify-email` (ยืนยันตอนสมัคร) และ `/account/security` (เปลี่ยนรหัสผ่าน + เปลี่ยนอีเมล)

## ยืนยันเบอร์โทรศัพท์ (โหมดจำลอง)

ใส่เบอร์ได้ตอนสมัคร (ไม่บังคับ) และยืนยันด้วยรหัส OTP 6 หลักที่หน้า `/account/security`

ตอนนี้ **ยังไม่ได้ต่อผู้ให้บริการ SMS จริง** รหัสจะพิมพ์ลง console ของ backend และแสดงบนหน้าเว็บเมื่อ `AUTH_DEV_SHOW_CODE=true` เพื่อให้สาธิตได้โดยไม่มีค่าใช้จ่าย เบอร์เก็บในรูปแบบ +66XXXXXXXXX และหนึ่งเบอร์ยืนยันได้กับบัญชีเดียว

เมื่อจะต่อของจริง (Twilio, ThaiBulkSMS ฯลฯ) ให้แก้แค่ `backend/src/lib/sms.ts` — เปลี่ยน `smsIsMocked()` ให้คืน `false` แล้วเขียนการเรียก API ของผู้ให้บริการใน `sendPhoneOtp()` ส่วนอื่นของระบบไม่ต้องแก้

## เข้าสู่ระบบด้วย QR

คอมแสดง QR → สแกนด้วยมือถือที่ล็อกอินอยู่แล้ว → กดอนุมัติ → คอมเข้าสู่ระบบเอง (ไม่ต้องมีแอปมือถือ)

ต้องติดตั้งตัวสร้างภาพ QR ก่อนหนึ่งครั้ง:

```bash
cd backend
npm install qrcode
```

| เรื่อง | ค่า |
| --- | --- |
| อายุ QR | 3 นาที |
| ความลับใน QR | สุ่ม 32 ไบต์ เก็บเป็น SHA-256 |
| ความลับที่คอมใช้ถามสถานะ | คนละตัวกับใน QR คนถ่ายรูป QR ไปจึงใช้แทนคอมไม่ได้ |
| ใช้ซ้ำ | ไม่ได้ อนุมัติแล้วใช้ได้ครั้งเดียว |

**ทดสอบด้วยมือถือจริง** ต้องให้มือถือเปิดเว็บของเครื่องคอมได้ ทำสองอย่างนี้

1. ใน `backend/.env` เปลี่ยน `FRONTEND_URL` และ `CORS_ORIGIN` เป็น IP ของเครื่องในวง LAN เช่น `http://192.168.1.50:5173` (ดู IP ด้วยคำสั่ง `ipconfig`)
2. รัน frontend ด้วย `npm run dev -- --host` แล้วให้มือถือต่อ Wi-Fi วงเดียวกัน

ถ้ายังไม่ย้ายเป็น IP วง LAN ลิงก์ใน QR จะเป็น `localhost` ซึ่งมือถือเปิดไม่ได้ (ทดสอบบนคอมเครื่องเดียวกันได้ปกติ)

## QR พร้อมเพย์ในหน้าชำระเงิน

ถ้าใส่ `PROMPTPAY_ID` ใน `backend/.env` หน้าชำระเงินจะสร้าง **QR พร้อมเพย์จริงที่สแกนด้วยแอปธนาคารได้** พร้อมระบุยอดเงินไว้แล้ว (สร้างตามมาตรฐาน EMVCo ใน `backend/src/lib/promptpay.ts`) ถ้าเว้นว่างไว้จะใช้ QR จำลองเหมือนเดิม

```env
PROMPTPAY_ID=0812345678     # เบอร์โทร 10 หลัก / เลขบัตรประชาชน 13 หลัก / เลข e-Wallet 15 หลัก
PROMPTPAY_NAME=ชื่อบัญชี     # ไม่บังคับ แสดงให้ผู้ซื้อเห็นว่าโอนเข้าบัญชีใคร
```

**ข้อควรระวัง** QR นี้โอนเงินเข้าบัญชีจริง และระบบยังไม่ได้ต่อ API ธนาคาร จึงตรวจเองไม่ได้ว่าโอนแล้วหรือยัง — การกด “ยืนยันชำระเงิน” ยังเป็นการยืนยันเองเหมือนเดิม ถ้าใช้สาธิตหน้าชั้นเรียนแนะนำให้ปล่อย `PROMPTPAY_ID` ว่างไว้ หรือทดสอบด้วยยอดเล็ก ๆ ก่อน

## เข้าสู่ระบบด้วย Google / Facebook / เบอร์โทร

หน้าเข้าสู่ระบบมี 4 ช่องทาง: อีเมล+รหัสผ่าน · เบอร์โทรศัพท์ (OTP) · Google · Facebook · และสแกน QR

**เบอร์โทรศัพท์** ใช้ได้ทันที ไม่ต้องตั้งค่าอะไร แต่ต้องเป็นเบอร์ที่ยืนยันไว้แล้วในหน้า `/account/security` (รหัส OTP ยังเป็นโหมดจำลอง แสดงบนหน้าจอและใน console)

**Google / Facebook** ต้องใส่ค่าใน `backend/.env` ก่อน ถ้าเว้นว่างไว้ปุ่มจะขึ้นว่า "ยังไม่ได้ตั้งค่า" และกดไม่ได้ (ระบบไม่พัง)

```env
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
FACEBOOK_APP_ID=1234567890
```

- Google: สร้าง OAuth Client ID ชนิด Web ที่ [Google Cloud Console](https://console.cloud.google.com/apis/credentials) แล้วเพิ่ม `http://localhost:5173` ใน Authorized JavaScript origins
- Facebook: สร้างแอปที่ [Meta for Developers](https://developers.facebook.com/apps) เปิดผลิตภัณฑ์ Facebook Login แล้วเพิ่ม `http://localhost:5173` ใน Valid OAuth Redirect URIs

เซิร์ฟเวอร์ตรวจโทเคนกับ Google/Facebook โดยตรงทุกครั้ง (ไม่เชื่อข้อมูลที่ส่งมาจากเบราว์เซอร์) จากนั้น

1. เคยผูกบัญชีโซเชียลนี้ไว้แล้ว → เข้าสู่ระบบทันที
2. ยังไม่เคยผูก แต่อีเมลตรงกับบัญชีเดิม → ผูกเข้ากับบัญชีนั้นให้
3. ไม่มีบัญชีเลย → สร้างบัญชีใหม่ให้อัตโนมัติ (ถือว่ายืนยันอีเมลแล้ว)

## บัญชีทดสอบ

| บทบาท | อีเมล | รหัสผ่าน |
| --- | --- | --- |
| Admin | admin@example.com | password123 |
| Player | player@example.com | password123 |
| Developer | dev@example.com | password123 |

## โครงสร้างโปรเจกต์

```
game-platform/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma     # โครงฐานข้อมูล (ใช้ร่วมกันทั้งทีม — แก้แล้วต้องบอกอีกคน)
│   │   └── seed.ts
│   └── src/
│       ├── server.ts         # จุดเริ่มต้นของ API
│       ├── lib/              # prisma client, env, อีเมล, ตรวจอีเมลจริง, อัปโหลดไฟล์
│       ├── middleware/auth.ts# JWT + การตรวจสิทธิ์ตามบทบาท
│       └── routes/           # auth, games, cart, orders, library, reviews, admin
└── frontend/
    └── src/
        ├── lib/api.ts        # ตัวกลางเรียก API ตัวเดียวของทั้งแอป
        └── pages/            # หน้าจอต่าง ๆ
```

## รายการ API

| Method | Path | ใครเรียกได้ |
| --- | --- | --- |
| POST | `/api/auth/register` | ทุกคน |
| POST | `/api/auth/verify-email` | ทุกคน (ยืนยันรหัส 6 หลักตอนสมัคร) |
| POST | `/api/auth/resend-code` | ทุกคน (ขอรหัสใหม่) |
| POST | `/api/auth/login` | ทุกคน (ต้องยืนยันอีเมลแล้ว) |
| POST | `/api/auth/forgot-password` | ทุกคน |
| POST | `/api/auth/reset-password` | ทุกคน (มีโทเคนจากอีเมล) |
| POST | `/api/auth/change-password` | ล็อกอินแล้ว |
| POST | `/api/auth/change-email` | ล็อกอินแล้ว (ส่งรหัสไปอีเมลใหม่) |
| POST | `/api/auth/change-email/verify` | ล็อกอินแล้ว (ยืนยันรหัส) |
| GET | `/api/auth/providers` | ทุกคน (ดูว่าช่องทางไหนเปิดใช้) |
| POST | `/api/auth/social` | ทุกคน (Google / Facebook) |
| POST | `/api/auth/phone-login/send-code` | ทุกคน |
| POST | `/api/auth/phone-login/verify` | ทุกคน |
| GET | `/api/auth/me` | ล็อกอินแล้ว |
| POST | `/api/phone/send-code` | ล็อกอินแล้ว (ส่ง OTP จำลอง) |
| POST | `/api/phone/verify` | ล็อกอินแล้ว |
| DELETE | `/api/phone` | ล็อกอินแล้ว |
| POST | `/api/qr/start` | ทุกคน (คอมขอ QR) |
| GET | `/api/qr/status/:pollSecret` | ทุกคน (คอมถามสถานะ) |
| GET | `/api/qr/scan/:token` | ทุกคน (มือถืออ่านคำขอ) |
| POST | `/api/qr/scan/:token/approve` | ล็อกอินแล้ว (บนมือถือ) |
| POST | `/api/qr/scan/:token/reject` | ล็อกอินแล้ว (บนมือถือ) |
| GET | `/api/payments/promptpay?amount=` | ล็อกอินแล้ว (QR พร้อมเพย์) |
| GET | `/api/games` | ทุกคน (guest) |
| GET | `/api/games/:slug` | ทุกคน (guest) |
| POST | `/api/games` | Developer (อนุมัติแล้ว) — multipart: ไฟล์เกม รูปปก ภาพหน้าจอ วิดีโอ |
| PATCH | `/api/games/:id` | Developer (เกมของตัวเอง) / Admin |
| DELETE | `/api/games/:id` | Developer (เกมของตัวเอง) / Admin |
| GET | `/api/games/mine/list` | Developer |
| GET/POST/DELETE | `/api/cart` | Player |
| GET/POST/DELETE | `/api/wishlist` | Player |
| POST | `/api/orders/checkout` | Player |
| GET | `/api/orders` | Player |
| GET | `/api/library` | Player |
| GET | `/api/library/:gameId/download` | เจ้าของสิทธิ์ |
| POST | `/api/reviews` | Player (ต้องมีเกมในคลัง) |
| POST | `/api/reviews/:id/reply` | Developer / Admin |
| GET | `/api/admin/games/pending` | Admin |
| PATCH | `/api/admin/games/:id/review` | Admin |
| PATCH | `/api/admin/developers/:id/review` | Admin |
| GET | `/api/admin/stats` | Admin |

## การทำงานร่วมกัน (Git workflow)

ห้าม commit ลง `main` ตรง ๆ แยก branch ต่อหนึ่งฟีเจอร์:

```bash
git checkout main
git pull                       # ดึงงานล่าสุดก่อนเริ่มทุกครั้ง
git checkout -b feature/cart
# ... เขียนโค้ด ...
git add .
git commit -m "เพิ่มหน้าตะกร้าสินค้า"
git push -u origin feature/cart
```

แล้วเข้า GitHub กด **Compare & pull request** → ให้อีกคนรีวิว → **Merge** เข้า `main`

**ข้อตกลงของทีม**

- ถ้าแก้ `prisma/schema.prisma` ต้องบอกอีกคนทันที อีกฝ่ายต้อง `git pull` แล้วรัน `npx prisma migrate dev`
- ห้าม commit ไฟล์ `.env` (ถูก ignore ไว้แล้ว) ถ้าเพิ่มตัวแปรใหม่ ให้เพิ่มชื่อไว้ใน `.env.example` ด้วย
- แบ่งงานตามโฟลเดอร์เพื่อลด conflict เช่น คนหนึ่งทำฝั่ง Player (ร้านค้า/ตะกร้า/ชำระเงิน/คลังเกม) อีกคนทำฝั่ง Developer dashboard + Admin

## งานที่ยังเหลือ (TODO)

- [ ] หน้าตะกร้า / ชำระเงิน / รายละเอียดเกม / แดชบอร์ดผู้พัฒนา / หน้าแอดมิน
- [ ] การดาวน์โหลดไฟล์เกมยังเป็น `<a href>` ธรรมดา ซึ่งไม่ส่ง JWT ไปด้วย — ต้องเปลี่ยนไปใช้ signed download URL หรือ fetch + blob
- [ ] อัปโหลดรูปภาพ/ภาพหน้าจอเกม และย้ายที่เก็บไฟล์ไป AWS S3
- [ ] หน้าสมัครสมาชิก และ context เก็บสถานะผู้ใช้ฝั่ง React
- [ ] เขียนชุดทดสอบกระบวนการแบบครบวงจร (อัปโหลด → อนุมัติ → สั่งซื้อ → License Key → ดาวน์โหลด)
