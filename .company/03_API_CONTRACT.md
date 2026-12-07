# 03_API_CONTRACT.md — ShrimpMarket001 Central API, Function & Variable Contract

> **ผู้ดูแลไฟล์ (Exclusive Owner):** `Agent 2 (Librarian)`
> **อัปเดตล่าสุด:** 2026-12-07 (Round 2 Full Codebase Scan — 33 Source Files + `index.html` 319 DOM IDs)
> **กฎเหล็ก (Read-Before-Write):** ทุก Agent ต้องอ่านไฟล์นี้และ `.company/04_KNOWN_BUGS.md` ก่อนเขียนหรือแก้ไขโค้ดเสมอ เพื่อป้องกันชื่อฟังก์ชัน, Parameters, Return Shape, Storage Keys หรือ DOM IDs ไม่ตรงกัน

---

## 1. ตัวแปรกลางมาตรฐาน (Shared Schema & Enums)

| ตัวแปร | ชนิดข้อมูล / ค่ามาตรฐาน | ไฟล์ต้นทาง | กฎเหล็กที่ผูกติด |
| :--- | :--- | :--- | :--- |
| `role` | `"farmer"` \| `"buyer"` \| `"worker"` \| `"admin"` | `models/user.js`, `auth/rbac.js` | ห้ามสมัคร `admin` เองจากหน้าเว็บ; แยกมุมมอง 4 บทบาทเข้มงวด |
| `shrimpSize` | `"S1"` \| `"S2"` \| `"A1"` \| `"A2"` \| `"B1"` | `data/shrimp_prices.json`, `logic/calculator.js`, `database/admin_ops.js` | ครบ 5 ไซส์กุ้งขาวแวนนาไม (Whiteleg Shrimp) |
| `hasOwnWorkers` | `boolean` | `logic/calculator.js`, `services/line_oa.js` | **`true` → `laborCost === 0` ทันที** (ห้ามมีค่าแฝง) |
| `laborCost` | `number` (บาท) | `logic/calculator.js` | `0` เมื่อ `hasOwnWorkers === true` |
| `planTier` | `"free"` \| `"pro"` | `models/user.js`, `database/subscriptions.js` | Guest ไม่เห็นหน้า Pricing ก่อนล็อกอิน |
| `isFirstProMonth` | `boolean` | `models/user.js`, `database/subscriptions.js` | `true` = เดือนแรก `290` บาท; `false` = `499` บาท |
| `hasUsedProPromo` | `boolean` | `models/user.js`, `database/subscriptions.js` | BR-21: ใช้สิทธิ์โปร `290` ได้ครั้งเดียวต่อบัญชี (คงค่า `true` แม้ downgrade) |
| `proMonthlyPrice` | `0` \| `290` \| `499` | `models/user.js`, `database/subscriptions.js` | Pro เดือนแรก `290` → เดือนถัดไป `499` |
| `platformFeeRate` | `0` | `models/user.js`, `database/subscriptions.js`, `logic/calculator.js` | ค่าธรรมเนียมแพลตฟอร์ม **0%** ทุกโหมด |
| `failedLoginAttempts` | `number` | `auth/auth.js`, `models/user.js` | ผิดครบ 3 ครั้ง (`>= 3`) → ล็อกบัญชี 15 นาที |
| `isAccountLocked` | `boolean` | `auth/auth.js`, `models/user.js` | ตรวจสถานะล็อกก่อนตรวจรหัสผ่านเสมอ |
| `accountStatus` | `"active"` \| `"suspended"` | `models/user.js`, `database/admin_ops.js` | บัญชี `suspended` ถูกปฏิเสธการล็อกอินและเคลียร์ session |
| `shippingType` | `"chilled"` \| `"frozen"` | `logic/logistics.js`, `database/orders.js`, `services/gps_alerts.js` | ผู้ซื้อเลือกได้เฉพาะ 2 แบบนี้เท่านั้น |
| `coldChainTempC` | `number` (°C) | `services/gps_alerts.js`, `services/line_oa.js` | Chilled ปกติ `0–4°C` (`>4°C` หรือ `<0°C` = Red Alert ป้องกัน Melanosis); Frozen ปกติ `-25` ถึง `-15°C` |
| `deliveryStatus` | `"processing"` \| `"in_transit"` \| `"delivered"` | `database/orders.js` | ต้อง `paid` + `delivered` + `confirmedReceived === true` จึงให้ดาว KPI ได้ |
| `dealStatus` | `"Processing"` \| `"InTransit"` \| `"Delivered"` \| `"Completed"` | `database/orders.js`, `services/kpi_ratings.js` | BR-16: รีวิว KPI ได้เฉพาะ `"Completed"` |
| `is_sample` | `boolean` | `database/store.js`, `services/kpi_ratings.js`, `services/line_oa.js`, `services/gps_alerts.js` | BR-18: แยกข้อมูลตัวอย่างออกจาก KPI/รายได้จริง |
| `bookingStatus` | `"pending"` \| `"confirmed"` \| `"unavailable"` \| `"expired"` | `database/workforce_bookings.js`, `database/store.js` | `expired` แสดงข้อความ `"หมดอายุ (ทีมไม่ตอบรับตามเวลา)"` และคืนวันว่างทันที |
| `crewResponseTimeoutHours` | `number` (`1–168`, ค่าตั้งต้น `24`) | `database/workforce_bookings.js`, `database/store.js` | ตั้งค่าได้เฉพาะ `admin` ใน `"ทีมคนงานต้องตอบรับการจองภายใน"` + บันทึก `adminLogs` |
| `onTime` | `boolean` (`true` = มาตามนัด / `false` = ไม่มาตามนัด) | `database/workforce_bookings.js` | ใช้คำนวณ `% มาตามนัด` ของทีมคนงาน (รีวิวทีมแยกจากรีวิวฟาร์ม 100%) |

---

## 2. Storage Keys Registry (`localStorage` + In-Memory Fallback)

ทุกโมดูลรองรับการทำงานทั้งใน Browser (`localStorage`) และ Node.js / `jsc -m` (In-Memory `Map` fallback):

| Storage Key | เจ้าของโมดูล | ข้อมูลที่จัดเก็บ |
| :--- | :--- | :--- |
| `shrimpmarket_db_v1` | `database/store.js` | `{ version: 4, users, session, adminInsights, subscriptions, complaints, priceOverrides, orders, workforceJobs, heroMotionSettings, systemSettings, workforceCrews, workforceBookings, crewReviews, adminLogs, notifications }` |
| `shrimpmarket_line_oa_settings_v1` | `services/line_oa.js` | ตั้งค่า LINE OA (`lineOaId`, `groupId`, `webhookMode`, `channels`, `enabledChannels`) |
| `shrimpmarket_line_oa_logs_v1` | `services/line_oa.js` | บันทึกการส่งข้อความ LINE OA (สูงสุด 200 รายการล่าสุด) |
| `shrimpmarket_gps_shipments_v2` | `services/gps_alerts.js` | รายการรถห้องเย็น GPS, `routeWaypoints`, `tempHistory`, สถานะ Alert |
| `shrimpmarket_kpi_ratings_v1` | `services/kpi_ratings.js` | คะแนนประเมิน KPI 360°, รีวิวออเดอร์ผู้ซื้อ, รีวิวแรงงาน/บริษัทแรงงาน |
| `shrimpmarket_chatbot_pos_v1` | `components/ui/chatbotView.js` | ตำแหน่ง `{ x, y }` ของแชทบอทที่ผู้ใช้ลากวาง |

---

## 3. Data Files Schema (`data/*`)

- **`data/shrimp_prices.json`**: Array of 5 objects (`S1`, `S2`, `A1`, `A2`, `B1`) — `{ shrimpSize, name, gradeLabel, speciesTh, speciesEn, countPerKg, pricePerKg, moqKg, farmProvince, farmProvinceId, farmName, image, fallbackImage }`
- **`data/provinces.json`**: Array of 13 Thailand provinces — `{ id, nameTh, region, lat, lng, isFarmOrigin }` (Origin farms: `chachoengsao`, `chonburi`, `rayong`, `chanthaburi`)

---

## 4. Module Inventory & Exported API Contract

### 4.1 Models — `models/user.js`
- **Constants:**
  - `USER_ROLES` (`FARMER`, `BUYER`, `WORKER`, `ADMIN`), `VALID_ROLES`, `PUBLIC_REGISTER_ROLES` (`['farmer', 'buyer', 'worker']`)
  - `WORKER_SKILLS` (`['catching', 'sorting', 'packing']`)
  - `PLAN_TIERS` (`FREE`, `PRO`), `ACCOUNT_STATUSES` (`ACTIVE`, `SUSPENDED`), `PLATFORM_FEE_RATE = 0`
- **Functions:**
  - `sha256Hex(message: string) -> string`
  - `hashPassword(password: string, salt?: string) -> string` (รูปแบบ `sha256$<salt>$<hex>`)
  - `verifyPassword(password: string, passwordHash: string) -> boolean`
  - `isValidRole(role: string) -> boolean`
  - `isValidPublicRole(role: string) -> boolean`
  - `normalizeWorkerSkills(skills: string[]) -> string[]`
  - `isValidAccountStatus(status: string) -> boolean`
  - `getCalendarMonthKey(date?: Date|string|number) -> string` (`YYYY-MM`)
  - `createUserRecord(params: object) -> UserRecord` (มี `passwordHash` — ห้ามส่งตรงเข้า UI)
  - `sanitizeUser(user: object|null) -> SafeUser|null` (ตัด `passwordHash` ออกเสมอ)

---

### 4.2 Auth & RBAC — `auth/auth.js`, `auth/rbac.js`

#### `auth/auth.js`
- **Constants:** `PASSWORD_MIN_LENGTH = 8`, `PASSWORD_MAX_LENGTH = 10`, `MAX_FAILED_LOGIN_ATTEMPTS = 3`, `LOCKOUT_DURATION_MS = 900000` (15 นาที)
- **Functions:**
  - `validatePassword(password: string) -> { valid, ok, errors: string[], rules: { length, hasLetter, hasNumber, hasSpecial, noWhitespace }, message }`
  - `registerUser({ username, email, password, role='buyer', fullName, phone, province, crewName, companyName, skills, memberCount, dailyRate, autoLogin=true }) -> { ok, user?, message?, code?, error?, errors?, rules? }`
  - `loginUser({ identifier?, email?, username?, password, now? }) -> { ok, user?, message?, locked?, isAccountLocked?, suspended?, failedLoginAttempts?, remainingAttempts?, lockedUntil?, unlockAt?, remainingLockMs?, remainingLockMinutes?, code?, error? }`
  - `logoutUser() -> { ok: true, message }`
  - `getCurrentUser(now?: number) -> SafeUser|null`
  - `requireAuth(actionLabel?: string) -> { ok, authenticated, user, code?, error? }`
  - `unlockUserAccount(adminUser, targetUserId) -> { ok, user?, message?, code?, error? }`

#### `auth/rbac.js`
- **Constants:**
  - `ROLE_ALLOWED_VIEWS`:
    - `guest`: `['home']`
    - `buyer`: `['home', 'market', 'gps', 'my-orders', 'line-oa', 'kpi-360', 'pricing', 'complaints']`
    - `farmer`: `['home', 'farmer-dashboard', 'workforce', 'calculator', 'line-oa', 'kpi-360', 'pricing', 'complaints']`
    - `worker`: `['home', 'worker-portal', 'line-oa', 'complaints']`
    - `admin`: ทั้ง 13 views (`home`, `market`, `calculator`, `gps`, `pricing`, `farmer-dashboard`, `my-orders`, `workforce`, `worker-portal`, `line-oa`, `kpi-360`, `complaints`, `admin-portal`)
- **Functions:**
  - `getAllowedViewsForRole(role) -> string[]`
  - `canAccessView(user, viewId: string) -> boolean`
  - `canAccessAdminData(user) -> boolean` (`role === 'admin'`)
  - `canSellShrimp(user) -> boolean` (`farmer` | `admin`)
  - `canBuyShrimp(user) -> boolean` (`buyer` | `admin`)
  - `canManageWorkforce(user) -> boolean` (`farmer` | `admin`)
  - `canViewFreshnessMonitor(user) -> boolean` (`buyer` | `admin`)
  - `canRateOrderKpi(user) -> boolean` (`buyer` เท่านั้น)
  - `canRateWorkforceKpi(user) -> boolean` (`farmer` | `admin`)
  - `getAdminInsights(user) -> { ok, is_sample?, data: { ...rawInsights, users, totalUsers, summaryByRole, summaryByPlan, subscriptionHistory } | null, code?, error? }`

---

### 4.3 Database — `database/store.js`, `database/subscriptions.js`, `database/orders.js`, `database/admin_ops.js`, `database/workforce_bookings.js`

#### `database/store.js`
- **Constants:** `STORAGE_KEY = 'shrimpmarket_db_v1'`, `DEFAULT_HERO_MOTION_SETTINGS = { enabled: true, intervalSeconds: 6 }`, `DEFAULT_SYSTEM_SETTINGS = { crewResponseTimeoutHours: 24, updatedAt: null, updatedBy: null }`
- **Lifecycle & Raw:** `getStorageMode()`, `initStore()`, `resetStore()`, `getState()`, `saveState(state)` (version 4 + auto-backfill ใน `hydrateState()`)
- **Users:** `getAllUsers()`, `findUserById(userId)`, `findUserByUsername(username)`, `findUserByEmail(email)`, `findUserByIdentifier(identifier)`, `insertUser(userRecord)`, `updateUser(userId, patchOrUpdater)`
- **Session:** `getSession()`, `setSession(session)`, `clearSession()`
- **Subscriptions & Insights:** `getSubscriptionHistory(userId?)`, `addSubscriptionRecord(record)`, `getRawAdminInsights()`
- **Complaints:** `getAllComplaints()`, `findComplaintById(complaintId)`, `insertComplaint(record)`, `updateComplaint(complaintId, patchOrUpdater)`
- **Price Overrides:** `getPriceOverrides()`, `setPriceOverride(shrimpSize, overridePatch)`, `resetPriceOverrides()`
- **Orders:** `getAllOrders()`, `findOrderById(orderId)`, `insertOrder(orderRecord)`, `updateOrder(orderId, patchOrUpdater)`
- **Workforce Jobs:** `getAllWorkforceJobs()`, `findWorkforceJobById(jobId)`, `insertWorkforceJob(jobRecord)`, `updateWorkforceJob(jobId, patchOrUpdater)`
- **Hero Motion & System Settings:** `getRawHeroMotionSettings()`, `saveHeroMotionSettings(patch)`, `getRawSystemSettings()`, `saveSystemSettings(patch)`
- **Round 2 Workforce Crews, Bookings, Crew Reviews, Logs & Notifications:**
  - `getAllWorkforceCrews()`, `findWorkforceCrewById(crewId)` (Seed 3 ทีมตะวันออก: `crew_ccs_01`, `crew_cbi_02`, `crew_ryg_03`)
  - `getAllWorkforceBookings()`, `findWorkforceBookingById(bookingId)`, `insertWorkforceBooking(bookingRecord)`, `updateWorkforceBooking(bookingId, patchOrUpdater)`
  - `getAllCrewReviews()`, `findCrewReviewById(reviewId)`, `insertCrewReview(reviewRecord)`, `updateCrewReview(reviewId, patchOrUpdater)`
  - `getAdminLogs()`, `addAdminLog(entry)`, `getAllNotifications()`, `insertNotification(entry)`

#### `database/subscriptions.js`
- **Constants:** `PLATFORM_FEE_RATE = 0`, `PRO_FIRST_MONTH_PRICE = 290`, `PRO_REGULAR_PRICE = 499`, `FREE_MONTHLY_RFQ_LIMIT = 3`
- **Functions:**
  - `getUpgradePricing(userOrId) -> { planTier, platformFeeRate, currency, currentPrice, firstMonthPrice, regularPrice, nextMonthPrice, isPromoEligible, hasUsedProPromo, isFirstProMonth, proMonthlyPrice, summary }`
  - `upgradeToPro(userId, now?) -> { ok, user?, invoice?, chargedAmount?, nextMonthPrice?, isFirstProMonth?, proMonthlyPrice?, platformFeeRate?, message?, code?, error? }`
  - `renewProSubscription(userId, now?) -> { ok, user?, invoice?, chargedAmount?, nextMonthPrice?, isFirstProMonth: false, proMonthlyPrice: 499, platformFeeRate: 0, message?, code?, error? }`
  - `downgradeToFree(userId) -> { ok, user?, message?, code?, error? }` (รักษา `hasUsedProPromo = true`)
  - `checkRfqQuota(userOrId, now?) -> { ok, allowed, unlimited, planTier?, limit, used, remaining, month?, message?, code?, error? }`
  - `consumeRfqQuota(userId, now?) -> { ok, allowed, user?, quota?, message?, code?, error? }`
  - `getUserSubscriptions(userId?) -> SubscriptionInvoice[]`

#### `database/orders.js`
- **Constants:** `PAYMENT_METHODS = ['promptpay_qr', 'bank_transfer', 'credit_card']`, `ORDER_SHIPPING_TYPES = ['chilled', 'frozen']`, `DELIVERY_STATUSES = ['processing', 'in_transit', 'delivered']`
- **Functions:**
  - `createPaidOrder(buyerUser, { items, shippingType='chilled', destinationProvinceId, originProvinceId, estimatedArrivalMinDate, estimatedArrivalMaxDate, deliveryWindowTextTh, shippingCost, subtotal?, totalAmount?, paymentMethod='promptpay_qr', distanceWarningInWeb, initialDeliveryStatus='in_transit' }) -> { ok, order, receipt?, message?, code?, error? }`
  - `getOrdersForUser(user) -> { ok, orders, total, code?, error? }`
  - `getOrderById(user, orderId) -> { ok, order, code?, error? }`
  - `advanceOrderDeliveryStatus(user, orderId, nextStatus) -> { ok, order, message?, code?, error? }`
  - `confirmOrderReceived(buyerUser, orderId) -> { ok, order, message?, code?, error? }` (เฉพาะ `buyer` เจ้าของออเดอร์ + `paid` + `delivered`)
  - `markOrderKpiRated(buyerUser, orderId) -> { ok, order, message?, code?, error? }`

#### `database/admin_ops.js`
- **Constants:** `COMPLAINT_STATUSES` (`open`, `in_review`, `resolved`), `VALID_COMPLAINT_STATUSES`, `COMPLAINT_CATEGORIES`, `COMPLAINT_DEPARTMENTS` (`buyer`, `farmer`, `worker`, `logistics`, `payment`, `system`), `WORKFORCE_JOB_STATUSES` (`assigned`, `accepted`, `in_progress`, `completed`, `declined`), `VALID_SHRIMP_SIZES`, `DEFAULT_MANAGED_PRICES`
- **Complaints:**
  - `submitComplaint(user, { subject, category?, department?, description, orderId? }) -> { ok, complaint, message?, code?, error? }`
  - `getComplaints(user, { status?, department? }?) -> { ok, complaints, total, code?, error? }`
  - `updateComplaintStatus(adminUser, complaintId, { status, adminNote? }) -> { ok, complaint, message?, code?, error? }`
- **Customers (Admin Only):**
  - `getAllCustomers(adminUser) -> { ok, customers, total, code?, error? }`
  - `updateCustomerProfile(adminUser, userId, patch) -> { ok, customer, user?, message?, code?, error? }`
- **Managed Prices:**
  - `getManagedShrimpPrices() -> ManagedPriceItem[]`
  - `updateShrimpPrice(adminUser, shrimpSize, { pricePerKg?, moqKg?, farmProvince?, farmName? }) -> { ok, item, prices?, message?, code?, error? }`
  - `resetManagedShrimpPrices(adminUser) -> { ok, prices?, message?, code?, error? }`
- **Hero Motion Settings:**
  - `getHeroMotionSettings() -> { enabled, intervalSeconds, updatedAt, updatedBy }`
  - `updateHeroMotionSettings(adminUser, { enabled?, intervalSeconds? }) -> { ok, settings, message?, code?, error? }`
- **Workforce Assignment:**
  - `getRegisteredWorkers() -> SafeWorkerUser[]`
  - `assignWorkforceJob(user, { workerId, farmName, province?, shrimpSize?, weightKg, harvestDate?, tasks?, wageAmount? }) -> { ok, job, message?, code?, error? }` (`farmer` | `admin` เท่านั้น)
  - `getWorkforceJobs(user) -> { ok, jobs, total, code?, error? }` (ปฏิเสธ `buyer`)
  - `updateWorkforceJobStatus(user, jobId, status) -> { ok, job, message?, code?, error? }`
- **Statistics (Admin Only):**
  - `getAdminStatistics(adminUser) -> { ok, usersByRole, complaintsStats, ordersStats, workforceStats, workforceBookingsStats, crewReviewsStats, systemSettings, priceStats, heroMotionSettings, estimatedMonthlyProRevenue, realEstimatedMonthlyProRevenue, platformFeeRate, hasSampleData, data, code?, error? }`

#### `database/workforce_bookings.js` *(Round 2 — ระบบจองทีมคนงานหมดอายุ 24 ชม. + รีวิวทีมแยกจากรีวิวฟาร์ม)*
- **Constants & Formatters:**
  - `DEFAULT_CREW_TIMEOUT_HOURS = 24`, `MIN_CREW_TIMEOUT_HOURS = 1`, `MAX_CREW_TIMEOUT_HOURS = 168`
  - `BOOKING_STATUSES` (`pending`, `confirmed`, `unavailable`, `expired`), `EXPIRED_STATUS_LABEL = "หมดอายุ (ทีมไม่ตอบรับตามเวลา)"`
  - `formatThaiDeadline(timestamp) -> string`
- **System Settings (Admin Only):**
  - `getSystemSettings() -> { crewResponseTimeoutHours, updatedAt, updatedBy }`
  - `updateSystemSettings(adminUser, { crewResponseTimeoutHours }) -> { ok, settings?, log?, message?, code?, error? }` (`1`–`168` ชม. + บันทึก `adminLogs`)
  - `getSystemAdminLogs(adminUser) -> { ok, logs, total, code?, error? }`
- **Crews & Rating Summary:**
  - `getCrewRatingSummary(crewId) -> { avgRating, onTimePct, visibleReviewCount, totalReviewCount }` (คำนวณเฉพาะรีวิวที่ `!isHidden`)
  - `getWorkforceCrews({ province?, includePhoneForAdmin=false, adminUser=null }?) -> CrewWithMetrics[]` (ซ่อน `leaderPhone` จาก non-admin ตาม BR-15)
- **Bookings & 24h Expiry (BR-09 No Double-Booking):**
  - `expireOverdueWorkforceBookings(now = Date.now()) -> { expiredCount, expiredBookings }`
  - `bookWorkforceCrew(farmerUser, { crewId, farmName, province, shrimpSize, weightKg, harvestDate, tasks, wageAmount?, now? }) -> { ok, booking?, notification?, deadlineTextTh?, message?, code?, error? }` (เฉพาะ `farmer`/`admin`, กันจองซ้อนวัน `CREW_ALREADY_BOOKED`)
  - `respondWorkforceBooking(adminUser, bookingId, decision: 'confirmed'|'unavailable', { note?, now? }?) -> { ok, booking?, message?, code?, error? }` (**Admin ONLY**, เปิดเผย `leaderPhone` เฉพาะเมื่อ `confirmed` ตาม BR-15)
  - `getWorkforceBookings(user, { now?, status? }?) -> { ok, bookings, total, code?, error? }` (แนบ `canReview` boolean)
  - `getWorkforceNotifications(user) -> { ok, notifications, total, code?, error? }`
- **Crew Reviews (แยกจากรีวิวฟาร์ม 100% — BR-16):**
  - `checkCrewReviewEligibility(farmerUser, booking, now = Date.now()) -> { eligible, code?, reason? }`
  - `canReviewWorkforceBooking(farmerUser, booking, now = Date.now()) -> boolean` (ตรวจ 4 ข้อ: `role==='farmer'` เจ้าของ, `confirmed`, หลังวันทำงาน, และยังไม่เคยรีวิว)
  - `submitCrewReview(farmerUser, bookingId, { rating, onTime, comment?, now? }) -> { ok, review?, summary?, message?, code?, error? }` (1–5 ดาว + `onTime` boolean + ล็อก `crewReviewed = true`)
  - `getAllCrewReviewsForAdmin(adminUser) -> { ok, reviews, total, code?, error? }`
  - `setCrewReviewVisibility(adminUser, reviewId, { isHidden, reason? }) -> { ok, review?, summary?, message?, code?, error? }` (**Admin ONLY**)

---

### 4.4 Core Logic & Cold-Chain — `logic/logistics.js`, `logic/calculator.js`

#### `logic/logistics.js`
- **Constants:** `ROAD_DISTANCE_FACTOR = 1.22`, `DEFAULT_AVG_SPEED_KMH = 65`, `FRESHNESS_THRESHOLD_HOURS = 6`, `IN_WEB_DISTANCE_WARNING_KM = 350`, `BUYER_SHIPPING_TYPES = ['chilled', 'frozen']`, `BUYER_SHIPPING_SPECS`, `PROVINCES` (13 จังหวัด), `BOX_SIZES` (โฟม 8/10/20/25/30 กก. + ลังพลาสติก 100 กก.), `ICE_RATES` (`block` 2.25, `crushed` 2.75, `slurry` 3.00), `TRANSPORT_MODES` (`cold_truck`, `chilled_parcel`, `farm_own_truck`)
- **Functions:**
  - `getProvinceById(provinceId: string) -> Province|null`
  - `getBoxSpec(boxSizeKg: number) -> BoxSpec`
  - `async loadProvinces(url?: string) -> Promise<Province[]>`
  - `calculateDistanceKm(origin: string|{lat,lng}, destination: string|{lat,lng}) -> number`
  - `calculateTransitHours(distanceKm: number, avgSpeedKmh?: number) -> { transitHours, exceedsFreshnessThreshold, thresholdHours, avgSpeedKmh }`
  - `calculateColdChainLogistics({ originProvinceId, buyerProvinceId, buyerCoords, weightKg, boxSizeKg, iceType, iceRatio, transportMode, avgSpeedKmh }) -> ColdChainResult`
  - `estimateDeliveryWindow(distanceKm, transitHours, shippingType='chilled', baseDate?) -> { shippingType, minDays, maxDays, estimatedArrivalMinDate, estimatedArrivalMaxDate, estimatedArrivalMinTh, estimatedArrivalMaxTh, deliveryWindowTextTh }`
  - `calculateBuyerShipping({ originProvinceId, buyerProvinceId, buyerCoords, weightKg, shippingType='chilled', baseDate?, avgSpeedKmh? }) -> { ok, shippingType, shippingCost, shippingCostPerKg, distanceKm, transitHours, deliveryWindow, deliveryWindowTextTh, inWebDistanceWarning, inWebDistanceWarningMessage, shouldEscalateLineOa, lineOaEscalationReason, recommendedShippingType, ... }`

#### `logic/calculator.js`
- **Constants:** `PLATFORM_FEE_RATE = 0`, `EASTERN_CORE_PROVINCES = ['chachoengsao', 'chonburi', 'rayong']`, `SHRIMP_PRICES` (5 ไซส์), `EASTERN_FARM_LOTS` (10 ล็อต 3 จังหวัดตะวันออก), `WORKFORCE_RATES` (`perKg`, `daily`, `pondLump`)
- **Functions:**
  - `getEffectiveShrimpPrices(managedPricesOverride?) -> EffectivePriceItem[]`
  - `getShrimpPriceBySize(shrimpSize: string, managedPricesOverride?) -> EffectivePriceItem|null`
  - `getFarmLots({ provinceId?, shrimpSize?, managedPrices?, buyerProvinceId='bangkok', shippingType='chilled', baseDate? }?) -> FarmLotWithDelivery[]`
  - `async loadShrimpPrices(url?: string) -> Promise<ShrimpPriceItem[]>`
  - `calculateLaborCost({ weightKg=500, hasOwnWorkers=false, mode='per_kg', ratePerKg=4, pondSize='standard' }) -> { hasOwnWorkers, mode, weightKg, laborCost, laborCostPerKg, breakdown: { catching, sorting, packing }, note }`
  - `calculateLandedCost({ shrimpSize, weightKg, pricePerKg?, managedPrices?, hasOwnWorkers, laborMode, laborRatePerKg, pondSize, originProvinceId, buyerProvinceId, buyerCoords, boxSizeKg, iceType, iceRatio, transportMode }) -> LandedCostResult`

---

### 4.5 Services — `services/line_oa.js`, `services/gps_alerts.js`, `services/kpi_ratings.js`, `services/chatbot.js`

#### `services/line_oa.js`
- **Constants:** `LINE_OA_CHANNELS` (`harvest_crew`, `buyer`, `farmer`, `pro_alerts`)
- **Functions:**
  - `getLineOaSettings() -> LineOaSettings`
  - `updateLineOaSettings(patch) -> LineOaSettings`
  - `sendHarvestCrewAlert({ orderId, farmName, province, shrimpSize, weightKg, harvestDate, hasOwnWorkers }) -> { ok, skipped, delivered, channel, hasOwnWorkers, laborCost, externalCrewDispatched, message, log }`
  - `sendOrderSummaryLine({ orderId, buyerName, farmerName, shrimpSize, weightKg, totalCost, platformFee=0, status }) -> { ok, delivered, deliveredCount, platformFee, platformFeeRate: 0, message, log, logs }`
  - `sendColdChainTempLineAlert({ shipmentId, coldChainTempC, remainingFreshnessMinutes, locationName }) -> { ok, delivered, channel, recipients, severity: 'CRITICAL', coldChainTempC, remainingFreshnessMinutes, message, log }`
  - `sendPaymentConfirmedLine({ orderId, buyerName, farmerName, itemsSummary, totalAmount, paymentMethod, paymentRef, shippingType, deliveryWindowTextTh, platformFee=0 }) -> { ok, delivered, deliveredCount, paymentStatus: 'paid', paymentStatusLabel: 'ชำระเงินเรียบร้อยแล้ว', paymentRef, platformFee, platformFeeRate: 0, message, log, logs }`
  - `sendFreshnessEscalationLine({ shipmentId, orderId, buyerName, coldChainTempC, transitHours, locationName, reason }) -> { ok, skipped, delivered, escalated, recipients: ['buyer','admin']|[], triggers: { tempExceeded, transitExceeded }, message?, log?, reason? }`
  - `getLineDispatchLogs() -> LineLog[]`, `clearLineDispatchLogs() -> []`, `getLineOaStorageMode() -> 'localStorage'|'memory'`

#### `services/gps_alerts.js`
- **Constants:** `SAFE_TEMP_MIN_C = 0`, `SAFE_TEMP_MAX_C = 4`, `CRITICAL_TEMP_MAX_C = 8`, `FROZEN_SAFE_MIN_C = -25`, `FROZEN_SAFE_MAX_C = -15`, `TRANSIT_ESCALATION_HOURS = 6`, `DISTANCE_WARNING_HOURS = 4.5`, `DISTANCE_WARNING_KM = 300`, `DELIVERY_STAGES` (`harvesting`, `packed`, `in_transit`, `arriving`, `delivered`)
- **Functions:**
  - `resolveDeliveryStage(progressPct: number) -> DeliveryStage`
  - `formatFreshnessMinutes(minutes: number) -> string`
  - `evaluateColdChainTemp(coldChainTempC: number, elapsedMinutes=0, { transitHours=0, shippingType='chilled', distanceKm=0 }?) -> { coldChainTempC, shippingType, transitHours, status: 'SAFE'|'CRITICAL', severity, isRedAlert, isAboveMax, isBelowMin, exceedsCriticalMax, inWebDistanceWarning, inWebWarningMessage, lineOaEscalationRequired, safeRangeC, remainingFreshnessMinutes, remainingFreshnessLabel, alertMessage, recommendedAction, evaluatedAt }`
  - `getActiveShipments() -> Shipment[]`
  - `getShipmentForOrder(orderId: string) -> Shipment|null`
  - `registerOrderShipment(order: object) -> { ok, created?, shipment?, error? }`
  - `resetActiveShipments() -> Shipment[]`
  - `simulateGpsStep(shipmentId?: string, overrideTempC?: number|null) -> { ok, shipment?, evaluation?, lineAlert?, freshnessEscalation?, error? }`

#### `services/kpi_ratings.js`
- **Constants:** `KPI_DIMENSIONS` (`buyer_to_farmer`, `farmer_to_buyer`, `both_to_logistics`, `both_to_workforce`)
- **Functions:**
  - `submitKpiRating({ dealId, dealStatus='Completed', direction, raterRole='buyer', targetName, scores, comment }) -> { ok, rating?, summary?, code?, error? }`
  - `submitBuyerOrderRating(buyerUser, order, { scores, comment }) -> { ok, rating?, summary?, code?, error? }` (เฉพาะ `buyer` + `paid` + `delivered` + `confirmedReceived === true`)
  - `submitFarmerWorkforceRating(farmerUser, { jobId, workerName, companyName, workerScore, companyScore, punctualityScore?, careScore?, comment }) -> { ok, rating?, summary?, code?, error? }` (เฉพาะ `farmer`)
  - `getKpiRatings({ includeSample=true, direction? }?) -> KpiRating[]`
  - `getKpiSummary({ includeSample=false }?) -> { overallAverage, sampleOverallAverage, displayOverallAverage, isSampleDisplay, totalRatings, realCount, sampleCount, allCount, excludesSampleFromKpi, byDimension, dimensions, buyerOrderStats, workforceStats, ratings, realRatings, sampleRatings }`
  - `resetKpiRatings() -> KpiRating[]`

#### `services/chatbot.js`
- **Constants:** `BOT_QUICK_QUESTIONS` (6 คำถามยอดนิยมภาษาไทย)
- **Functions:**
  - `askShrimpBot(question: string, { user?, managedPrices?, orders? }?) -> { ok: true, intent, reply, suggestions: string[], timestamp }`

---

### 4.6 UI Controllers (`components/ui/*`)

| โมดูล | Export หลัก | เมธอดที่ Return / ค่าคงที่สำคัญ |
| :--- | :--- | :--- |
| `app.js` | `renderTopBarRoleArea(user)`, `syncHomepageRoleCtas(user)` | Entry point ผูกทุก Controller + Event บนหน้าเว็บ |
| `navigation.js` | `createNavigationController({ onViewChange, onAccessDenied })` | `bindEvents`, `navigate`, `navigateTo`, `syncRoleVisibility`, `syncAdminVisibility`, `closeMobileDrawer`, `getActiveView()` |
| `catalog.js` | `SHRIMP_SIZES`, `SHRIMP_CATALOG`, `getDeliveryEstimateText`, `getLiveShrimpCatalog`, `getLiveEasternFarmLots`, `getShrimpBySize`, `formatThb` | ซิงก์ราคา 5 ไซส์และล็อตฟาร์มตะวันออก 3 จังหวัด |
| `authModal.js` | `createAuthModalController({ onAuthSuccess, showToast })` | `bindEvents`, `open`, `close` |
| `cart.js` | `createCartController({ getUser, requireAuth, canBuyShrimp, onRequireLogin, onOrderPlaced, showToast })` | `bindEvents`, `openCart`, `closeCart`, `addItem`, `clearCart`, `renderCart`, `getItems()`, `getShippingType()` |
| `calculatorView.js` | `createCalculatorController({ onLaborStateChange })` | `bindEvents`, `refreshPrices`, `renderColdChainCalculator`, `renderWorkforceCalculator`, `renderFarmerDashboardLabor` |
| `gpsView.js` | `createGpsController({ getUser, onTempAlertTriggered, showToast })`, `clampZoom`, `buildGoogleMapEmbedUrl`, `buildGoogleMapDirectionsUrl`, `latLngToWorldPx`, `worldPxToLatLng`, `MAP_TILE_SIZE`, `MIN_MAP_ZOOM`, `MAX_MAP_ZOOM`, `DEFAULT_MAP_ZOOM` | `bindEvents`, `render`, `zoomIn`, `zoomOut`, `toggleMapType`, `recenter`, `selectShipmentByOrderId`, `getMapState()` |
| `lineOaView.js` | `createLineOaController({ getLaborState, getUser, showToast })` | `bindEvents`, `renderSettings`, `renderLogs`, `dispatchOrderNotifications` |
| `kpiView.js` | `createKpiController({ getUser, showToast })` | `bindEvents`, `render` |
| `pricingView.js` | `createPricingController({ getUser, requireAuth, onRequireLogin, onPlanUpdated, showToast })` | `bindEvents`, `render` |
| `workforceView.js` | `createWorkforceViewController({ getUser, onJobUpdated, showToast })` | `bindEvents`, `renderFarmerWorkforcePanel`, `renderWorkerPortal` |
| `complaintsView.js` | `createComplaintsController({ getUser, onComplaintSubmitted, showToast })` | `bindEvents`, `render` |
| `adminPortalView.js` | `createAdminPortalController({ getUser, onPricesUpdated, onCustomersUpdated, onHeroMotionUpdated, onWorkforceBookingUpdated, showToast })` | `bindEvents`, `render`, `setTab(tab)` (6 แท็บ: `stats`, `workforce`, `reviews`, `complaints`, `prices`, `customers`) |
| `heroMotion.js` | `createHeroMotionController()` | `bindEvents`, `refreshSettings`, `isPlaying()`, `getActiveScene()`, `getIntervalSeconds()` |
| `chatbotView.js` | `createChatbotController({ getUser })`, `clampWidgetPosition`, `CHATBOT_POS_STORAGE_KEY`, `DRAG_THRESHOLD_PX` | `bindEvents`, `open`, `minimize`, `togglePanel`, `setPosition(x, y)`, `sendQuestion`, `getState()` |

---

## 5. Key DOM IDs Registry (`index.html` — รวมทั้งหมด 319 IDs, 0 Duplicate)

> ห้ามเปลี่ยนชื่อ ID ต่อไปนี้โดยไม่แจ้ง `@librarian` และอัปเดตทุก Controller + Test Suite

- **Shell & Top Bar / Drawer:** `globalScrim`, `drawerToggleBtn`, `topRightRoleArea`, `topBarGuestActions`, `openLoginBtn`, `openRegisterBtn`, `topBarUserActions`, `userRoleChip`, `userAvatarInitial`, `userDisplayName`, `userDisplayRole`, `topBuyerOrdersBtn`, `cartOpenBtn`, `cartBadge`, `topFarmerSellBtn`, `topWorkerPortalBtn`, `topAdminCenterBtn`, `logoutBtn`, `appShell`, `leftDrawer`, `workerPortalNavItem`, `complaintsNavItem`, `adminNavItem`, `drawerProCard`, `drawerUpgradeProBtn`, `mainContent`, `toastContainer`
- **Views (13 Views):** `view-home`, `view-market`, `view-calculator`, `view-gps`, `view-pricing`, `view-farmer-dashboard`, `view-my-orders`, `view-workforce`, `view-worker-portal`, `view-line-oa`, `view-kpi-360`, `view-complaints`, `view-admin-portal`
- **Home & Market:** `appleHeroStage`, `heroScenePond`, `heroSceneSea`, `heroSceneHarvest`, `heroAquacultureCanvas`, `homeHeroTitle`, `storyTourSection`, `startWebTourBtn`, `storyTourTrack`, `homeShowcaseCarousel`, `carouselPrevBtn`, `carouselNextBtn`, `homeShowcaseTrack`, `carouselDots`, `ctaFarmerCard`, `ctaFarmerBtn`, `ctaBuyerCard`, `ctaBuyerBtn`, `homeMarketLinkBtn`, `homeProvinceFilterBar`, `homeShrimpGrid`, `homePriceTableBody`, `marketFilterBar`, `marketShrimpGrid`
- **Cold-Chain Calculator:** `coldChainCalcForm`, `calcShrimpSize`, `calcWeightKg`, `calcOriginProvince`, `calcBuyerProvince`, `calcBuyerLat`, `calcBuyerLng`, `calcBoxSize`, `calcTransportMode`, `calcIceType`, `calcIceRatio`, `calcHasOwnWorkers`, `calcLandedPerKg`, `calcTotalSummary`, `calcFreshnessWarning`, `calcDistanceKm`, `calcTransitHours`, `calcShrimpCost`, `calcPackagingCost`, `calcIceCost`, `calcTransportCost`, `calcLaborCost`, `calcDripLoss`, `calcPlatformFee`, `calcGrandTotal`
- **GPS Map & Cold-Chain Alert:** `gpsShipmentTabs`, `gpsOpenGoogleMapsLink`, `gpsMapViewport`, `gpsGoogleMapFrame`, `gpsVisualMap`, `gpsLiveOverlay`, `gpsZoomInBtn`, `gpsZoomOutBtn`, `gpsMapTypeBtn`, `gpsRecenterBtn`, `gpsZoomLevelDisplay`, `gpsStageTimeline`, `gpsInWebWarning`, `gpsCriticalAlert`, `gpsCriticalAlertText`, `gpsCriticalFreshnessPill`, `gpsTempDisplay`, `gpsStatusPill`, `gpsRemainingFreshness`, `gpsRouteLabel`, `gpsProgressLabel`, `gpsProgressBar`, `gpsCoordsLabel`, `gpsTempSlider`, `gpsStepBtn`, `gpsPresetSafeBtn`, `gpsPresetHotBtn`, `gpsEvalMessage`, `gpsShipmentId`, `gpsVehicleInfo`, `gpsCargoInfo`, `gpsLocationName`, `gpsTempHistory`
- **Pricing / Farmer / Orders / Workforce / Worker Portal:** `pricingUserStatus`, `proPriceAmount`, `proPricePeriod`, `proPriceSubnote`, `upgradeProBtn`, `renewProBtn`, `farmerListingForm`, `farmerHasOwnWorkers`, `farmerLaborCostDisplay`, `farmerListingsList`, `myOrdersContainer`, `workforceHasOwnWorkers`, `workforceLaborCostDisplay`, `wfAssignJobForm`, `registeredWorkersList`, `farmerAssignedJobsList`, `workerProfileSummary`, `workerPortalJobsList`
- **LINE OA / KPI 360° / Complaints / Admin:** `lineOaIdInput`, `lineCrewGroupInput`, `lineToggleHarvestCrew`, `lineToggleBuyer`, `lineToggleFarmer`, `lineToggleProAlerts`, `lineSaveSettingsBtn`, `lineTestHarvestBtn`, `lineTestOrderBtn`, `lineDispatchLogFeed`, `kpiSummaryGrid`, `kpiBuyerOrderPanel`, `kpiBuyerOrderForm`, `kpiFarmerWorkforcePanel`, `kpiFarmerWorkforceForm`, `kpiRatingForm`, `kpiRatingsList`, `complaintForm`, `myComplaintsList`, `adminPortalContent`
- **Cart Drawer, Payment Modal, Auth Modal & Chatbot:** `cartDrawer`, `cartCloseBtn`, `cartItemsContainer`, `cartShippingChilledBtn`, `cartShippingFrozenBtn`, `cartDestinationProvince`, `cartDeliveryWindowText`, `cartDistanceWarning`, `cartSubtotal`, `cartShippingCost`, `cartPlatformFee`, `cartGrandTotal`, `cartCheckoutBtn`, `paymentModal`, `paymentReceiptBox`, `paymentFormBody`, `paymentMethodSelect`, `paymentQrBox`, `paymentConfirmBtn`, `paymentGoOrdersBtn`, `authModal`, `loginForm`, `registerForm`, `regRole`, `regWorkerFields`, `pwRuleLength`, `pwRuleLetter`, `pwRuleNumber`, `pwRuleSpecial`, `pwRuleNoSpace`, `chatbotWidget`, `chatbotPanel`, `chatbotDragHandle`, `chatbotMinimizeBtn`, `chatbotCloseBtn`, `chatbotMessages`, `chatbotQuickQuestions`, `chatbotForm`, `chatbotInput`, `chatbotFab`
- **Round 2 Workforce Booking & Crew Review Modal (`index.html`):** `wfBookingNotifications`, `wfBookTimeoutBadge`, `wfCrewProvinceFilter`, `wfCrewDirectoryList`, `wfBookCrewForm`, `wfBookTimeoutNotice`, `wfBookResultBanner`, `wfBookCrewSelect`, `wfBookFarmName`, `wfBookProvince`, `wfBookHarvestDate`, `wfBookShrimpSize`, `wfBookWeightKg`, `wfBookWageAmount`, `wfBookCrewSubmitBtn`, `wfMyBookingsCountBadge`, `wfMyBookingsList`, `crewReviewModal`, `crewReviewModalTitle`, `crewReviewModalCloseBtn`, `crewReviewBookingSummary`, `crewReviewFormAlert`, `crewReviewForm`, `crewReviewBookingId`, `crewReviewRatingValue`, `crewReviewOnTimeValue`, `crewReviewRatingGroup`, `crewReviewOnTimeGroup`, `crewReviewOnTimeYes`, `crewReviewOnTimeNo`, `crewReviewComment`, `crewReviewSubmitBtn`
- **Round 2 Dynamic Admin Portal IDs (`adminPortalView.js`):** `adminTabStats`, `adminTabWorkforce`, `adminTabReviews`, `adminTabComplaints`, `adminTabPrices`, `adminTabCustomers`, `adminSystemSettingsCard`, `adminCrewTimeoutHours`, `adminSaveSystemSettingsBtn`, `adminWorkforceAlertBanner`, `adminSimulateExpireBtn`

---

## 6. CSS Design Tokens & Breakpoints Summary (`styles/*`)

- **ไฟล์ในขอบเขต `Agent 3A (ui-responsive)`:** `styles/tokens.css`, `styles/layout.css`, `styles/components.css`
- **Core Tokens (`styles/tokens.css`):**
  - Surfaces: `--bg-page: #F5F5F7`, `--bg-surface: #FFFFFF`, `--bg-glass: rgba(255,255,255,0.86)`
  - Brand: `--brand-blue: #0071E3`, `--brand-navy: #1428A0`
  - Status: `--status-success: #047857`, `--status-warning: #B45309`, `--status-danger: #DC2626`
  - Layout: `--topbar-height: 64px`, `--drawer-width: 268px`, `--container-max: 1200px`
  - Typography: `--font-sans`, `body { line-height: 1.6; overflow-x: hidden; overflow-wrap: break-word; }`, `h1–h4 { line-height: 1.35; }`
- **Responsive 4-Device Breakpoints (`styles/layout.css` & `styles/components.css`):**
  - Desktop `>= 1200px` | Tablet `768px–1199px` | Foldable `540px–767px` & Cover `<= 360px` | Mobile `361px–539px` (เป้าหมาย QA หลัก `375px–430px` / iPhone `390×844`)
- **Round 2 UI Component Classes (`styles/components.css`):** `.crew-grid`, `.crew-card` (`.is-selected`), `.crew-metrics-row`, `.crew-rating-badge`, `.crew-ontime-badge`, `.booking-card` (`--pending`, `--confirmed`, `--unavailable`, `--expired`), `.booking-deadline-pill`, `.booking-expired-banner`, `.booking-contact-strip`, `.crew-review-box`, `.crew-star-btn` (`>=44px`), `.crew-ontime-btn` (`>=44px`), `.crew-review-card` (`--hidden`), `.admin-alert-banner`, `.admin-settings-row`, `.admin-hours-input` (`>=44px`)

---

## 7. Seed Accounts Quick Reference (สำหรับ QA & Verification)

| บทบาท (`role`) | Username | Email | รหัสผ่าน | สถานะเริ่มต้น |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin` | `admin@shrimpmarket.th` | `Admin.2026` | `pro`, `active` |
| `farmer` | `farmer01` | `farmer@shrimpmarket.th` | `Farm.2026` | `free`, `active` |
| `buyer` | `buyer01` | `buyer@shrimpmarket.th` | `Buy.2026` | `free`, `active` |
| `worker` | `worker01` | `worker@shrimpmarket.th` | `Work.2026` | `free`, `active` (ทีมจับกุ้งบางปะกง โปร) |
| `worker` | `worker02` | `worker2@shrimpmarket.th` | `Crew.2026` | `free`, `active` (ทีมคัด-แพ็ก ชลบุรี เอ็กซ์เพรส) |
