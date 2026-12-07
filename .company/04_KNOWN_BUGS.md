# 04_KNOWN_BUGS.md — ShrimpMarket001 Known Bugs & Fix Registry

> **ผู้ดูแลไฟล์ (Exclusive Owner):** `Agent 2 (Librarian)`
> **วัตถุประสงค์:** บันทึกประวัติบั๊กและวิธีแก้ไขถาวร เพื่อป้องกันไม่ให้ Agent ใดแก้บั๊กวนลูปหรือทำให้บั๊กเดิมกลับมาอีก (**Read-Before-Write**)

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

---

## บั๊กที่กำลังติดตามในรอบปัจจุบัน (Active Self-Healing Queue)
*(ว่าง — ปิดครบทั้ง 5 รายการ `BUG-R1-01` ถึง `BUG-R1-05` แล้ว • รอ `Agent 9 (human-qa)` ยืนยันปิดรอบใน `.company/05_QA_REPORT.md`)*
