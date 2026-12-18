# ระบบแพลตฟอร์มจำหน่ายและจัดการเกมดิจิทัล

Digital Game Sales and Management Platform System
ปริญญานิพนธ์ สาขาวิศวกรรมคอมพิวเตอร์ วิทยาลัยวิศวกรรมศาสตร์ มหาวิทยาลัยรังสิต ปีการศึกษา 2569

- ณัฐชนน นกแก้ว (6602034)
- สุวิจักขณ์ ศรีโชคไพศาล (6610568)

อาจารย์ที่ปรึกษา: อาจารย์จิรวุฒิ สินธุวณิชเศรษฐ์

## ภาพรวม

เว็บขายเกมแบบทดลอง มี 4 บทบาท

| บทบาท | ทำอะไรได้ |
| --- | --- |
| ผู้เยี่ยมชม | ดูร้านค้า ค้นหา/กรองเกม ดูรายละเอียดเกม สมัครสมาชิก |
| ผู้เล่น | ใส่ตะกร้า ชำระเงินจำลอง รับ License Key ดาวน์โหลดเกมจากคลังเกม ดูประวัติการสั่งซื้อ |
| ผู้พัฒนา | (รอผู้ดูแลอนุมัติบัญชีก่อน) เพิ่ม/แก้ไขเกม อัปโหลดรูปปก ภาพหน้าจอ และไฟล์เกมทดสอบ ส่งให้ผู้ดูแลตรวจ |
| ผู้ดูแลระบบ | ตรวจและอนุมัติเกม (ดาวน์โหลดไฟล์มาทดสอบได้) อนุมัติผู้พัฒนา ระงับผู้ใช้ ดูคำสั่งซื้อ เพิกถอน License Key |

- **การชำระเงินเป็นระบบจำลองทั้งหมด** ไม่มีการตัดเงินจริงและไม่บันทึกเลขบัตร
  บัตรทดสอบ `4242 4242 4242 4242` = สำเร็จ, `4000 0000 0000 0002` = ธนาคารปฏิเสธ, หรือเลือก QR จำลอง
- **ราคา** เก็บเป็น `DECIMAL(10,2)` และแสดงทศนิยม 2 ตำแหน่งเสมอ เช่น ฿349.50
- **License Key** รูปแบบ `HAFT-XXXXX-XXXXX-XXXXX-CCCCC` สุ่มด้วย `crypto.randomBytes` ฐานข้อมูลบังคับ UNIQUE
  ชุดท้ายเป็นตัวตรวจสอบ HMAC ที่ผูกกับผู้ซื้อและเกม (ปลอมหรือย้ายไปใช้กับเกม/บัญชีอื่นไม่ได้)
  ผู้ดูแลเพิกถอนคีย์ได้ และมี API ตรวจคีย์ `POST /api/licenses/verify`
- **ไฟล์เกม** เก็บใน `backend/uploads/private` ไม่มีลิงก์สาธารณะ ดาวน์โหลดได้เฉพาะเจ้าของสิทธิ์ผ่าน API
  (จำกัดขนาดไฟล์ทดสอบ 50 MB ปรับได้ที่ `MAX_GAME_FILE_MB`)
- ข้อกำหนดการใช้งานและลิขสิทธิ์อยู่ที่หน้า `/terms` ต้องยอมรับตอนสมัคร ตอนชำระเงิน และตอนผู้พัฒนาส่งเกม

## ฐานข้อมูล (7 ตาราง)

`User` · `AuthCode` · `Category` · `Game` · `CartItem` · `Order` · `OrderItem`
(ข้อมูลผู้พัฒนาอยู่ใน `User`, การชำระเงินอยู่ใน `Order`, คลังเกมและ License Key อยู่ใน `OrderItem`)

## เทคโนโลยีที่ใช้

| ส่วน | เทคโนโลยี |
| --- | --- |
| Frontend | React 18 + TypeScript + Vite + React Router |
| Backend | Node.js + Express + TypeScript + Zod + Multer |
| ฐานข้อมูล | PostgreSQL + Prisma ORM |
| ยืนยันตัวตน | JWT + bcrypt + รหัส 6 หลักทางอีเมล (Nodemailer) |

## สิ่งที่ต้องติดตั้งก่อน

1. [Node.js LTS](https://nodejs.org)
2. [PostgreSQL](https://www.postgresql.org/download/windows/) — จดรหัสผ่านของ user `postgres` ไว้
3. [Git](https://git-scm.com) และ [Visual Studio Code](https://code.visualstudio.com)

## วิธีรัน

ครั้งแรก (ที่โฟลเดอร์นอกสุดของโปรเจกต์):

```bash
# 1) สร้างฐานข้อมูลชื่อ gameplatform ใน pgAdmin หรือ psql
# 2) คัดลอก backend/.env.example เป็น backend/.env แล้วใส่รหัสผ่าน PostgreSQL ใน DATABASE_URL
npm run setup      # ติดตั้งแพ็กเกจ + สร้างตาราง
npm run seed       # ใส่บัญชีทดสอบ หมวดหมู่ และเกมตัวอย่าง 12 เกม
npm run dev        # เปิด backend + frontend + Prisma Studio ใน terminal เดียว
```

| ส่วน | ที่อยู่ |
| --- | --- |
| เว็บ | http://localhost:5173 |
| API | http://localhost:5000/api/health |
| Prisma Studio | http://localhost:5555 |

**อัปเดตจากเวอร์ชันเก่า (ฐานข้อมูล 19 ตาราง):** โครงสร้างฐานข้อมูลเปลี่ยนทั้งหมด ให้รัน `npm run db:reset` หนึ่งครั้ง
คำสั่งนี้ **ลบข้อมูลเดิมทั้งหมด** แล้วสร้างตารางใหม่พร้อมข้อมูลทดสอบ

คำสั่งอื่น: `npm run seed` (รันซ้ำได้), `npm run studio`, `restart-all.bat` (ปิด node.exe ที่ค้างแล้วรันใหม่)

## บัญชีทดสอบ (รหัสผ่าน `password123` ใช้ในเครื่องตัวเองเท่านั้น)

| อีเมล | บทบาท |
| --- | --- |
| admin@example.com | ผู้ดูแลระบบ |
| player@example.com | ผู้เล่น |
| dev@example.com, dev2@example.com | ผู้พัฒนา (อนุมัติแล้ว) |
| newdev@example.com | ผู้พัฒนา (รออนุมัติ) |

ตอนพัฒนาที่ยังไม่ได้ตั้งค่า SMTP ให้ตั้ง `AUTH_DEV_SHOW_CODE=true` รหัส 6 หลักจะแสดงในหน้าต่าง backend

## API หลัก

| Method | Path | สิทธิ์ |
| --- | --- | --- |
| POST | /api/auth/register, /verify-email, /resend-code, /login, /forgot-password, /reset-password | ทุกคน |
| GET | /api/auth/me | สมาชิก |
| GET | /api/games, /api/games/categories, /api/games/:slug | ทุกคน |
| GET/POST/DELETE | /api/cart | ผู้เล่น |
| POST | /api/orders/checkout (ชำระเงินจำลอง) · GET /api/orders | ผู้เล่น |
| GET | /api/library · /api/library/:gameId/download | ผู้เล่น |
| POST | /api/licenses/verify | ทุกคน (จำกัดจำนวนครั้ง) |
| GET/POST/PATCH/DELETE | /api/games/mine, /api/games, /api/games/:id | ผู้พัฒนา |
| GET/PATCH | /api/admin/stats, games, developers, users, orders, licenses | ผู้ดูแลระบบ |
