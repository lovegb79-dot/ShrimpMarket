# 04_KNOWN_BUGS.md — ShrimpMarket001 Known Bugs & Fix Registry

> **ผู้ดูแลไฟล์ (Exclusive Owner):** `bug-gatekeeper` (รายงานตรงต่อ `@supreme-commander`)
> **วัตถุประสงค์:** บันทึกประวัติบั๊ก กฎห้ามผิดซ้ำ และด่านตรวจสอบคุณภาพ (Quality Gate) เพื่อป้องกันไม่ให้ Agent ใดแก้บั๊กวนลูปหรือทำให้บั๊กเดิมกลับมาอีก (**Read-Before-Write**)

---

## บั๊กที่พบและแก้ไขถาวรแล้ว (Historical Resolved Bugs)

| Bug ID | อาการที่พบ | สาเหตุรากเหง้า (Root Cause) | วิธีแก้ถาวร (Permanent Fix) | ไฟล์ที่เกี่ยวข้อง | สถานะ |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **BUG-001** | ป้ายราคา Pro แสดง `499 บาท / เดือนแรก` และปุ่ม CTA หน้าแรกไม่ซิงก์หลังใช้สิทธิ์โปร | `#proPricePeriod` ถูก hardcode และไม่ได้ซิงก์ปุ่ม CTA ทุกจุดตาม `pricing.isPromoEligible` | ซิงก์ `#proPricePeriod` และปุ่ม CTA ทุกจุดตาม `planTier` + `isPromoEligible` | `components/ui/pricingView.js` | `RESOLVED` |
| **BUG-002** | ล็อกอินบัญชีแรงงาน `worker01` / `Work.2026` แจ้งรหัสผิดบนเบราว์เซอร์ที่เคยเปิดเว็บเก่า | `hydrateState()` ใน `database/store.js` ไม่ได้แทรก seed accounts ใหม่เข้า `localStorage` เดิมจาก Phase 1–3 | เพิ่ม Auto-Backfill missing seed accounts และ self-heal `passwordHash` ใน `hydrateState()` | `database/store.js` | `RESOLVED` |
| **BUG-003** | โหมดแช่แข็ง `-18°C` ขึ้น Red Alert ผิดพลาดใน `gpsView.js` | `evaluateColdChainTemp` ไม่ได้แยกช่วงปลอดภัยของ `shippingType === "frozen"` | แยกเกณฑ์ `frozen` (`<= -15°C` SAFE) และ `chilled` (`0–4°C` SAFE) | `services/gps_alerts.js`, `components/ui/gpsView.js` | `RESOLVED` |
| **BUG-004** | ตัวอักษรบนมือถือซ้อนกันแนวตั้ง และปุ่มแชทบอทบังเนื้อหาล่างสุด | ปุ่มใน `.top-bar` ตัดคำแนวตั้ง, `line-height` ภาษาไทยชิดเกินไป, ขาด bottom safe-area, และ FAB แชทบอทกว้างเกินไป | ใช้ `white-space: nowrap` ปุ่ม top-bar, Thai `line-height >= 1.35`, `padding-bottom: calc(96px + env(safe-area-inset-bottom))`, และย่อ `#chatbotFab` เป็นวงกลม `48px` | `styles/layout.css`, `styles/components.css`, `components/ui/chatbotView.js` | `RESOLVED` |
| **BUG-R1-01** | สระ/วรรณยุกต์ภาษาไทยเสี่ยงซ้อนทับในหัวข้อและป้ายสถานะบนมือถือ | `.hero-title` (`1.15`), `.landed-highlight__value` (`1.15`), และ `.user-chip__meta` (`1.2`) มี `line-height < 1.32` | ปรับ `line-height` เป็น `.hero-title: 1.35`, `.user-chip__meta: 1.35`, และ `.landed-highlight__value: 1.32` | `styles/components.css` | `RESOLVED` |
| **BUG-R1-02** | Touch Targets บนมือถือ (`<= 767px`) ต่ำกว่าเกณฑ์ `44px` ทำให้กดยาก | ปุ่ม `.top-bar button` / `.btn--sm` (40px), `.icon-close-btn` (34px), `.qty-stepper button` (24px), `.gps-map-ctrl-btn` (36px), `.chatbot-icon-btn` (30px), `.carousel-arrow-btn` (42px) ต่ำกว่า `44px` | เพิ่มกฎ `@media (max-width: 767px)` บังคับ `min-height: 44px` (และ `min-width: 44px` สำหรับปุ่มไอคอน/stepper/map control/carousel/chatbot icon รวมถึงจอนอก `<= 360px`) | `styles/layout.css`, `styles/components.css` | `RESOLVED` |
| **BUG-R1-03** | ความเสี่ยงล้นจอมือถือ `375px–390px` และ Foldable `<= 360px` | `.toast-container` (`max-width: 380px; right: 22px`), `.admin-bar-row` (fixed grid `110px 1fr 84px`), `.inline-num-input`/`.inline-text-input` ขาด `max-width: 100%`, และ `.table-wrap` ขาด touch scroll clamp | ปรับ `.toast-container` เป็น `left: 12px; right: 12px; max-width: calc(100vw - 24px);` บน `<= 767px`, `.admin-bar-row` บน `<= 600px` เป็น `minmax(76px, 92px) 1fr auto`, เพิ่ม `max-width: 100%` ให้ inline inputs และ `.table-wrap` พร้อม `-webkit-overflow-scrolling: touch` | `styles/layout.css`, `styles/components.css` | `RESOLVED` |
| **BUG-R1-04** | Flex Containers บางจุดขาด `flex-wrap: wrap` เสี่ยงบีบหรือล้นขอบขวาบนจอมือถือ | `.cart-item`, `.cart-item__controls`, `.cold-chain-alert`, `.toggle-row`, `.log-entry__meta` ไม่ได้เปิด `flex-wrap: wrap` และ input ใน `.chatbot-panel__form` ขาด `min-width: 0` | เพิ่ม `flex-wrap: wrap;` ครบทั้ง 5 selectors และตั้ง `flex: 1; min-width: 0;` ให้ input ใน `.chatbot-panel__form` | `styles/components.css` | `RESOLVED` |
| **BUG-R1-05** | Inline styles ใน HTML/JS ขาด `flex-wrap: wrap` หรือใช้ `height: 38px` / `min-width: 220px` เสี่ยงล้นจอนอก Foldable (`<=360px`) และต่ำกว่า Touch Target `44px` | inline styles ใน `adminPortalView.js` (:128, :292, :423), `kpiView.js` (:256), และ `index.html` (:653, :677, :985, :1466) ใช้ความสูง 38px/ความกว้างคงที่และไม่มี `flex-wrap: wrap` | ปรับ `#adminHeroMotionInterval` และ input หมายเหตุแอดมินเป็น `min-height: 44px; max-width: 100%;` (`min-width: min(220px, 100%)`), เพิ่ม `flex-wrap: wrap; gap: 8px;` ใน header/pill rows ของ `adminPortalView.js`, `kpiView.js`, `index.html`, และตั้ง `#chatbotInput` เป็น `min-height: 44px; min-width: 0; flex: 1;` | `components/ui/adminPortalView.js`, `components/ui/kpiView.js`, `index.html` | `RESOLVED` |
| **BUG-P3-01** | ชุดเทสเดิม `tests/brd_full_suite.mjs` บรรทัด 64 ล้มเหลวเมื่อเพิ่มตาราง/กราฟราคากลาง `mex.moc.go.th` (ค้าปลีกและค้าส่ง) บนหน้าแรก | เงื่อนไขเก่าห้ามคำว่า `ค้าปลีก` บนหน้าแรก ซึ่งขัดกับข้อกำหนดใหม่ที่ต้องแสดงราคากลางกระทรวงพาณิชย์ทั้งค้าส่งและค้าปลีก | อัปเดตเงื่อนไขใน `tests/brd_full_suite.mjs` ให้ตรวจสอบตาราง/กราฟ `mex.moc.go.th` (ค้าปลีกและค้าส่ง) พร้อมคงกฎห้ามระบบตัดบัตร/ชำระเงินออนไลน์ในเว็บอย่างเคร่งครัด | `tests/brd_full_suite.mjs` | `RESOLVED` |

---

## กฎห้ามผิดซ้ำ (Non-Regression Rules)

1. **ห้ามใช้ Emoji เด็ดขาด (`EMOJI_COUNT === 0`):** ทุกไฟล์ใน `src/` และ `index.html` ต้องใช้ Vector SVG Icons เท่านั้น
2. **ทุกปุ่มและฟอร์มต้องใช้งานได้จริง 100%:** ทุก `data-action` ใน `src/ui/*.js` และ `index.html` ต้องมี handler ใน `src/ui/app.js` ครบ 100% (ปัจจุบัน 32/32) และทุก `<form>` ต้องมี submit handler ครบ 100%
3. **ห้ามมีระบบตัดบัตรหรือชำระเงินออนไลน์ในเว็บ:** การอัปเกรด Pro และปิดดีลต้องใช้ช่องทางนอกระบบ (LINE OA / โทรศัพท์) เท่านั้น ห้ามมีฟอร์มกรอกเลขบัตรเครดิต CVV หรือ Payment Gateway ใน UI
4. **แยกกฎ Cold-Chain `chilled` vs `frozen` ให้ชัดเจน:**
   - `chilled` (`2–8°C`): ต้องเตือนความสดเมื่อระยะเวลาขนส่ง `> 6 ชม.` และเตือนเมื่ออุณหภูมิอยู่นอกช่วง `2–8°C`
   - `frozen` (`-18°C`): ห้ามขึ้นเตือนเกณฑ์ 6 ชม. แต่ต้องคิดเรทห้องเย็นแช่แข็ง/เจลเย็น และเตือน `danger` เฉพาะเมื่ออุณหภูมิ `> -18°C`
   - เมื่อ `hasOwnWorkers === true` ค่าแรง `catching`/`sorting`/`packing` ต้องเป็น `0` เสมอ
5. **ความครบถ้วนของข้อมูลฟาร์มและล็อตทั้ง 14 รายการ:** ทุกล็อตและฟาร์มต้องมี `district`, `province`, `monthlyCapacityKg`, `completedDealsCount`, `ratingAvg`, `coldChainType` (`'chilled' | 'frozen'`) ครบ และตรงกับคอลัมน์ใน `docs/supabase_schema.sql`
6. **ซิงก์ข้อมูลทันทีเมื่ออัปเดตโปรไฟล์ฟาร์มหรือสมัครทีมคนงาน:**
   - `updateFarmProfileInDb` / `updateFarmProfile` ต้องบล็อกบทบาทที่ไม่ใช่ `farmer`/`admin`/`super_admin` และซิงก์ข้อมูลความน่าเชื่อถือไปทุกล็อตของฟาร์มทันที
   - `submitWorkerApplicationInDb` / `submitWorkerApplication` ต้องบันทึกทีมใหม่เข้าฐานข้อมูล/`state.crews` ทันที และค้นหาผ่าน `getCrewsInDb`/`searchCrews` ได้ทั้งทักษะภาษาไทย/อังกฤษ + จังหวัด + อำเภอ
7. **ความปลอดภัยบัญชีแอดมิน:** บล็อก Admin Quick Demo Login, บังคับรหัสผ่าน Admin 8–10 ตัวอักษร, และล็อก 5 นาทีเมื่อกรอกผิดครบ 3 ครั้ง

---

## ด่านตรวจสอบคุณภาพก่อนปล่อยผ่าน (Release Quality Gate)

> **สถานะด่านล่าสุด (2026-12-08):** **PASSED (ปล่อยผ่านได้ 100% — 0 Blockers)**
> **คำสั่งตรวจหลัก:** `/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m /Users/dechawichhoomarj/Desktop/ShrimpMarket001/tests/brd_full_suite.mjs`

| Gate ID | รายการตรวจสอบ (Quality Gate) | เกณฑ์ผ่าน (Pass Criteria) | ผลตรวจล่าสุด | สถานะ |
| :---: | :--- | :--- | :--- | :---: |
| **QG-01** | BRD & Security Full Suite (`jsc -m`) | ผ่านทุก test case (`0 FAILED`, Exit Code `0`) | `11/11 PASSED (0 FAILED)` | `PASS` |
| **QG-02** | Zero-Emoji Policy | `EMOJI_COUNT === 0` ใน `src/` และ `index.html` | `0` (ตรวจครบทุกไฟล์ `.js/.mjs/.css/.html`) | `PASS` |
| **QG-03** | Interactive Control Coverage | `data-action` และ `<form>` มี handler ครบ 100% | `data-action` `32/32 (100%)`, Forms `100%` | `PASS` |
| **QG-04** | No Online Card / Payment Gateway | ไม่พบฟอร์มตัดบัตร/Payment Gateway ใน UI | `0 hits` (ใช้ LINE OA / โทรศัพท์เท่านั้น) | `PASS` |
| **QG-05** | Cold-Chain & Landed Cost Logic | `chilled` (เตือน `>6 ชม.`) vs `frozen` (`-18°C` ไม่เตือน 6 ชม., เรทแช่แข็ง) + `hasOwnWorkers=true => 0` | ผ่าน Test #4 | `PASS` |
| **QG-06** | Farm Trust Data, MOC Prices & Worker Apply | 14 ล็อตครบ 6 ฟิลด์ + SQL ครบ + ตาราง/กราฟ `mex.moc.go.th` + แก้โปรไฟล์ฟาร์ม + สมัคร/กรองคนงาน | ผ่าน Test #1, #7, #8, #9, #10 | `PASS` |

---

## บั๊กที่กำลังติดตามในรอบปัจจุบัน (Active Self-Healing Queue)
*(ว่าง — 0 Blockers • ผ่านด่าน Quality Gate ครบทั้ง QG-01 ถึง QG-06 พร้อมให้ `@supreme-commander` สรุปส่งมอบต่อไปยัง `@coordinator` เพื่อ Commit และ Push ขึ้น GitHub)*
