# 02_RULES.md — กฎเหล็กและเขตแดนการทำงาน บริษัทซอฟต์แวร์อัตโนมัติ 10 Agents (ShrimpMarket001)

> **ระบบ:** Self-Healing Multi-Agent System (10 Agents)
> **คลังกลาง:** `.company/` (`01_SPEC.md`, `02_RULES.md`, `03_API_CONTRACT.md`, `04_KNOWN_BUGS.md`, `05_QA_REPORT.md`, `06_PROGRESS.md`)

---

## 1. โครงสร้าง 10 Agents และขอบเขตไฟล์ (ห้ามแก้ข้ามเขตเด็ดขาด!)

| # | Agent (ชื่อตำแหน่ง) | Swarm Handle | ขอบเขตไฟล์ที่รับผิดชอบ (Exclusive Ownership) | หน้าที่หลักและข้อห้ามเด็ดขาด |
| :---: | :--- | :---: | :--- | :--- |
| **1** | **Agent 1 (Commander)** | `coordinator` | `.company/01_SPEC.md`, `.company/02_RULES.md`, `.company/06_PROGRESS.md`, Merge/Deploy Control | แตกงานย่อยลง `06_PROGRESS.md`, สั่งงานตามลำดับ, คุมภาพรวมทั้งบริษัท |
| **2** | **Agent 2 (Librarian)** | `librarian` | `.company/03_API_CONTRACT.md`, `.company/04_KNOWN_BUGS.md` (เฉพาะใน `.company/` เท่านั้น) | สแกนโค้ดอัปเดต `03_API_CONTRACT.md` และสรุปประวัติบั๊กลง `04_KNOWN_BUGS.md` — **ห้ามแก้โค้ดเว็บเด็ดขาด** |
| **3A** | **Agent 3A (UI/UX & Responsive)** | `ui-responsive` | `styles/*` (`tokens.css`, `layout.css`, `components.css`) | ดูแล CSS, Layout สไตล์ Apple/Samsung, แถบหมวดหมู่บน/ซ้าย, แอนิเมชันฟาร์มกุ้ง และ Responsive มือถือ (`375px–430px`) — ห้ามแก้ logic/auth/database |
| **3B** | **Agent 3B (Frontend Portal)** | `frontend` | `index.html`, `components/ui/*`, `assets/*` | ดูแล HTML/JS หน้าพอร์ทัล, ตะกร้าสินค้า, รูปกุ้งสด, พรีวิวราคาตามไซส์ (กุ้งขาว) และระบบให้ดาว KPI 360 องศา — ห้ามแก้ CSS หลักทับกับ 3A โดยไม่ประสาน |
| **4** | **Agent 4 (Auth & Security)** | `auth-db` | `auth/*`, `models/user.js`, `database/subscriptions.js` | ลงทะเบียนบังคับ (เกษตรกร/ผู้ซื้อ/แรงงาน/แอดมิน), รหัสผ่าน **8–10 ตัวอักษร** (ตัวเลข+อังกฤษ+อักขระพิเศษ), Lockout เมื่อกรอกผิด 3 ครั้ง, และอัปเกรด Pro (290 เดือนแรก / 499 บาท/เดือน) |
| **5** | **Agent 5 (Pricing & Supply Chain)** | `cold-chain` | `logic/calculator.js`, `logic/logistics.js`, `data/shrimp_prices.json`, `data/provinces.json` | คำนวณต้นทุนกุ้ง, ค่าแรงจับ/คัด/แพ็ก (**0 บาททันทีเมื่อฟาร์มมีคนเอง**), ค่าน้ำแข็ง/ลัง, ระยะทางจากพิกัดผู้ซื้อ และเรทค่ารถห้องเย็น |
| **6** | **Agent 6 (Admin & Database)** | `auth-db` | `database/store.js`, `database/admin_ops.js`, `database/orders.js` | หน้า/ข้อมูล Dashboard แอดมินจัดการข้อมูลทั้งหมด, ปรับราคากลาง, จัดการลูกค้า/คำร้องเรียน และเชื่อมต่อฐานข้อมูล/Google Sheets |
| **7** | **Agent 7 (Integrations & Cold-Chain)** | `alerts-kpi` | `services/line_oa.js`, `services/gps_alerts.js`, `services/kpi_ratings.js`, `services/chatbot.js` | เชื่อมต่อ LINE OA แจ้งเตือนทีมจับ/คัด/แพ็ก, ตัวจำลอง GPS และแจ้งเตือนอุณหภูมิห้องเย็นป้องกันกุ้งดำ (**Melanosis**) |
| **8** | **Agent 8 (Code Auditor & Bug Fixer)** | `auditor` | ตรวจโค้ดทุกไฟล์ + แก้บั๊กตามใบสั่งใน `.company/05_QA_REPORT.md` (เฉพาะไฟล์ที่มีใบสั่งบั๊ก) | ตรวจ Console Error (ต้องเป็น **0%**) และแก้ไขโค้ดตามใบสั่งใน `05_QA_REPORT.md` พร้อมแจ้ง `Agent 2` บันทึกลง `04_KNOWN_BUGS.md` |
| **9** | **Agent 9 (E2E Human Simulator)** | `human-qa` (+ `qa-tester`) | `.company/05_QA_REPORT.md`, `tests/*` | **ห้ามแก้โค้ดเว็บเด็ดขาด!** เปิดเบราว์เซอร์/จำลองมนุษย์ทดสอบ `http://127.0.0.1:8091` ทั้งจอมือถือ (`390×844`) และ Desktop กดทุกฟีเจอร์ ตรวจจุดล้นจอ/ซ้อนทับ และเขียนรายงานลง `.company/05_QA_REPORT.md` |

---

## 2. กฎเหล็ก 3 ข้อบังคับใช้กับทุก Agent (Non-Negotiable Iron Rules)

1. **Mobile-First & No Overflow:**
   - ทุก Container ต้องใช้ `flex-wrap: wrap;` และ `overflow-wrap: break-word;` (ยกเว้นแถบสโครลแนวนอนที่ตั้ง `overflow-x: auto` พร้อม `max-width: 100%`)
   - **ห้ามกำหนดความกว้างตายตัว (`width` / `min-width`) เกินหน้าจอมือถือ (`375px–430px`) เด็ดขาด**
   - ห้ามมี Horizontal Page Overflow (`scrollWidth <= innerWidth`) บนจอ iPhone `390×844` และทุกขนาดหน้าจอ
2. **Read-Before-Write:**
   - ก่อนแก้ไขโค้ดทุกครั้ง ทุก Agent **ต้องอ่าน `.company/03_API_CONTRACT.md` และ `.company/04_KNOWN_BUGS.md` เสมอ** เพื่อไม่ให้ใช้ชื่อฟังก์ชัน/ตัวแปรผิด หรือแก้บั๊กวนลูป
3. **Self-Healing Loop (วงจรซ่อมแซมตัวเองอัตโนมัติ):**
   - `Agent 9 (Human Simulator)` ทดสอบและเขียนรายงานบั๊กลง `.company/05_QA_REPORT.md`
   - -> `Agent 3A (UI/UX & Responsive)` แก้ปัญหา CSS/Layout/Mobile และ `Agent 8 (Code Auditor & Bug Fixer)` แก้ปัญหา JS/Logic/Console Error ทันที
   - -> `Agent 2 (Librarian)` บันทึกประวัติบั๊กและวิธีแก้ลง `.company/04_KNOWN_BUGS.md` (และอัปเดต `03_API_CONTRACT.md` หากมี API เปลี่ยน)
   - -> `Agent 9` เทสต์ซ้ำและอัปเดต `.company/05_QA_REPORT.md` จนกว่าจะผ่าน **100% (Console Error = 0, Mobile Overflow = 0)**

---

## 3. กฎเหล็กสเปกและตัวแปรกลาง (Spec & Shared Variables)

- **Password Policy:** ยาว **8–10 ตัวอักษรเท่านั้น** (ตัวอักษรอังกฤษ + ตัวเลข + อักขระพิเศษ เช่น `.`) + Lockout เมื่อกรอกผิด **3 ครั้ง**
- **Platform Fee & Pro Tier:** ค่าธรรมเนียม **0%**; Pro Tier เดือนแรก **290 บาท/เดือน** → เดือนถัดไป **499 บาท/เดือน**
- **Workforce Add-on:** `hasOwnWorkers === true` → `laborCost === 0` ทันที
- **Role Isolation:** `role` ∈ `["farmer", "buyer", "worker", "admin"]` — มุมบนขวาแสดงเฉพาะไอคอนบทบาทของตน
- **Cold-Chain Melanosis Guard:** แช่เย็น `0–4°C` (แช่แข็ง `-18°C`), เกินเกณฑ์แจ้ง Red Alert + LINE OA ทันที
