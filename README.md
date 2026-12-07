# ShrimpMarket — แพลตฟอร์มตลาดกลางวางแผนซื้อขายกุ้งสดออนไลน์

**ShrimpMarket (`ShrimpMarket001`)** คือเว็บแอปพลิเคชันตลาดกลาง B2B/B2C สำหรับวางแผนซื้อขายกุ้งล่วงหน้าและพร้อมส่ง เชื่อมโยง **เกษตรกรผู้เลี้ยงกุ้ง (Farmer)**, **ผู้ซื้อ (Buyer Free / Pro)**, **หัวหน้าทีมคนงานจับ-คัด-แพ็ก (Crew Leader)**, และ **ผู้ให้บริการขนส่งห้องเย็น (Transport Provider)** พร้อมเชื่อมต่อ **Supabase PostgreSQL + Real-time Database**

> **หลักการสำคัญของแพลตฟอร์ม:** ไม่มีตะกร้าสินค้า และไม่มีระบบตัดเงิน/ชำระเงินออนไลน์ในเว็บ เพื่อลดความเสี่ยงด้านการเงินและให้ผู้ซื้อ-ฟาร์มเจรจาตกลงกันอย่างโปร่งใสโดยเห็นต้นทุนถึงมือครบทุกรายการก่อนตัดสินใจ

---

## ความสามารถหลักของระบบ

### 1. หน้าตลาดกลางสาธารณะก่อนเข้าสู่ระบบ (Flagship Storefront Landing)
- **Hero Motion Slider (Smooth Ken Burns):** ภาพความละเอียดสูงเคลื่อนไหวนุ่มนวลสไตล์เว็บสินค้าชั้นนำ ไม่มีข้อความเอกสาร BRD หรือตารางแผนการเงินปน
- **ล็อตกุ้งสดจาก 3 จังหวัดนำร่อง (ฉะเชิงเทรา, ชลบุรี, สมุทรสาคร):** ครอบคลุมกุ้งขาวแวนนาไม (30, 40, 50, 60, 70 ตัว/กก.), กุ้งก้ามกราม (15–16, 20–25 ตัว/กก.), กุ้งกุลาดำ และกุ้งมังกร แสดงราคาหน้าฟาร์มและปุ่ม `ดูรายละเอียด / สั่งซื้อ`
- **แนวโน้มราคาตลาดย้อนหลังหลายปี (2024–2026 ค้าปลีก vs ค้าส่ง):** กราฟเส้น SVG และตารางเปรียบเทียบ เลือกดูได้แบบรายเดือน / รายไตรมาส / รายปี พร้อมลิงก์อ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์ (`mex.moc.go.th`) และไฟล์ข้อมูล [`docs/moc_shrimp_prices.csv`](docs/moc_shrimp_prices.csv)
- **ผู้ช่วยแชตบอทขนาดย่อ (Compact AI Assistant Widget):** ปุ่มแชต SVG มุมขวาล่าง พับเก็บได้ ตอบคำถามไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ และวิธีคำนวณต้นทุนถึงมือ
- **ซ่อนเครื่องมือภายในก่อนล็อกอิน:** เครื่องคำนวณต้นทุนถึงมือ ระบบสั่งซื้อ การแจ้งเตือนคำสั่งซื้อ และเมนูจัดการฟาร์ม/คนงาน/ขนส่ง/แอดมิน จะแสดงเฉพาะหลังล็อกอินตามสิทธิ์ของแต่ละบทบาทเท่านั้น

### 2. ระบบสมาชิกและสิทธิ์ตามบทบาท (Role-Based Portals)
- **เกษตรกร (Farmer Portal):** ลงประกาศล็อตกุ้งล่วงหน้า (สูงสุด 30 วัน) และพร้อมส่ง, ตอบรับ RFQ และจัดสรรสต็อก (`Reserved Stock` กันจองเกินอัตโนมัติ), จองทีมคนงาน และยื่นเอกสารตรวจสอบฟาร์ม
- **ผู้ซื้อ (Buyer Free & Pro Portal):** ส่งคำขอใบเสนอราคา (Free 3 ครั้ง/เดือน, Pro ไม่จำกัด 490 บ./เดือน โปรเดือนแรก 290 บ.), ก๊อบปี้ข้อความสรุปล็อตส่ง LINE OA/โทร, ตรวจรับสินค้าปลายทางพร้อมคำนวณ `% สูญเสียจริง` และรีวิวแยก 3 ฝั่ง (ฟาร์ม / ทีมคนงาน / ผู้ขนส่ง)
- **หัวหน้าทีมคนงาน (Crew Leader Portal):** รับงาน/ปฏิเสธงานจอง (กันจองซ้อนวัน) และบันทึกน้ำหนักชั่งจริงวันจับ (แจ้งเตือนอัตโนมัติหากได้น้อยกว่ายอดจอง)
- **ผู้ให้บริการขนส่ง (Transport Provider Portal):** เสนอราคาค่าขนส่งจริง (Shipping Quote) และอัปเดตสถานะจัดส่งพร้อมบันทึกอุณหภูมิห้องเย็น
- **ผู้ดูแลระบบ (Admin & Super Admin Portal — ซ่อนช่องทางเข้าสู่ระบบที่ `#/admin-login` หรือ Footer `Admin Portal`):** แดชบอร์ด KPI และรายได้จริง (แยก `is_sample = true` ออกจากยอดจริงชัดเจน), อนุมัติป้าย Verified ฟาร์ม, เปิดสิทธิ์ Buyer Pro, แก้ไขราคากลาง และตั้งค่าพารามิเตอร์ระบบ (เฉพาะ Super Admin)

---

## โครงสร้างโปรเจกต์

```text
ShrimpMarket001/
├── index.html                      # หน้าหลักโหลด Supabase JS v2 + ES Modules (Zero Build Step)
├── netlify.toml                    # ค่าตั้ง Deploy แบบ Static บน Netlify
├── styles/
│   └── app.css                     # สไตล์ UI แบบ Clean Minimalist (Mobile-First, Vector Icons Only)
├── src/
│   ├── core/
│   │   ├── auth.js                 # ระบบยืนยันตัวตน นโยบายรหัสผ่าน และระบบล็อกบัญชี 5 นาที
│   │   ├── store.js                # ตัวจัดการสถานะ Local Cache และข้อมูลบัญชีเริ่มต้น
│   │   ├── landedCost.js           # เครื่องยนต์คำนวณต้นทุนถึงมือและแจ้งเตือนความสด
│   │   └── workflow.js             # ลอจิกธุรกิจครบวงจร (RFQ, 10 สถานะดีล, จองทีม, KPI)
│   ├── services/
│   │   ├── supabaseClient.js       # ตั้งค่าการเชื่อมต่อ Supabase Client
│   │   └── db.js                   # CRUD + Supabase Real-time Subscription ตรงตาม Data Dictionary
│   ├── data/
│   │   └── seed.js                 # ข้อมูลอ้างอิงและข้อมูลตัวอย่าง (is_sample = true)
│   └── ui/
│       ├── icons.js                # ชุดไอคอน Vector SVG (Lucide-style, ห้ามใช้ Emoji)
│       ├── views_landing.js        # หน้าตลาดกลางสาธารณะ 5 แท็บ + กราฟเส้น SVG
│       ├── views_calculator.js     # หน้าจอเครื่องคำนวณต้นทุนถึงมือ
│       ├── views_portal.js         # พอร์ทัลเฉพาะบทบาททั้ง 6 บทบาท
│       └── app.js                  # ตัวควบคุมหลักและ Event Router
├── docs/
│   ├── supabase_schema.sql         # สคริปต์ SQL 46 ตาราง 29 ENUMs ตรงตาม Data Dictionary 100%
│   └── reference/                  # เอกสารอ้างอิง BRD และ Data Dictionary
└── tests/
    └── brd_full_suite.mjs          # ชุดทดสอบอัตโนมัติ (รันได้ด้วย JavaScriptCore / Node)
```

---

## การตั้งค่า Supabase Database

1. เปิด **Supabase Dashboard → SQL Editor → New Query**
2. คัดลอกคำสั่งทั้งหมดจากไฟล์ [`docs/supabase_schema.sql`](docs/supabase_schema.sql) ไปวางแล้วกด **Run**
   - ด้านบนสุดมี `DROP TABLE IF EXISTS ... CASCADE;` และ `DROP TYPE IF EXISTS ... CASCADE;` สามารถรันทับได้ทันทีโดยไม่ติด Error ตารางซ้ำ
   - สร้างครบ **46 ตาราง**, **29 ENUMs**, RLS Policies, Realtime Publication และข้อมูลตัวอย่าง (`is_sample = true`)

---

## บัญชีทดสอบ (Test Accounts)

### ผู้ใช้ทั่วไป (กดปุ่ม Quick Test Login ในหน้าเข้าสู่ระบบได้ทันที)
| บทบาท | อีเมล / ชื่อผู้ใช้ | รหัสผ่าน |
|---|---|---|
| เกษตรกร (Farmer) | `farmer01@shrimpmarket.th` (`farmer01`) | `Farm.2026` |
| ผู้ซื้อ Pro (Buyer Pro) | `buyerpro@shrimpmarket.th` (`buyerpro`) | `Pro.2026` |
| ผู้ซื้อฟรี (Buyer Free) | `buyerfree@shrimpmarket.th` (`buyerfree`) | `Free.2026` |
| หัวหน้าทีมคนงาน (Crew Leader) | `crew01@shrimpmarket.th` (`crew01`) | `Crew.2026` |
| ผู้ขนส่งห้องเย็น (Transport) | `trans01@shrimpmarket.th` (`trans01`) | `Cold.2026` |

### ผู้ดูแลระบบ (เข้าผ่านลิงก์ `Admin Portal` มุมล่าง Footer หรือ `#/admin-login` เท่านั้น)
| บทบาท | อีเมล (Email) | รหัสผ่าน (8–10 ตัวอักษร) |
|---|---|---|
| Admin | `admin@shrimpmarket.th` | `Admin@2026` |
| Super Admin | `super@shrimpmarket.th` | `Super.2026` |

*(กรอกรหัสผ่าน Admin ผิดติดต่อกัน 3 ครั้ง ระบบจะล็อกบัญชีชั่วคราว 5 นาทีพร้อมนับถอยหลังและบันทึกลงตาราง `admin_logs`)*

---

## การรันทดสอบบนเครื่อง (Local Development)

โปรเจกต์นี้เป็น Pure Static HTML5 + ES Modules ไม่ต้อง Build สามารถเปิดด้วย HTTP Server ใดก็ได้ เช่น:

```bash
python3 -m http.server 8091 --bind 127.0.0.1
```

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://127.0.0.1:8091`
