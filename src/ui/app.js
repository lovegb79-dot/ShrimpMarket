/**
 * ShrimpMarket — ตัวควบคุมหลักของแอปพลิเคชัน (Application Controller)
 * - Public Marketplace First: หน้าตลาดกลางซื้อขายกุ้งสด + ข้อมูลความน่าเชื่อถือฟาร์ม + กราฟ/ตารางราคากลางกระทรวงพาณิชย์ + สมัครงานทีมจับ-คัด-แพ็ก
 * - แยกช่องทางเข้าสู่ระบบผู้ใช้ทั่วไป (รหัสผ่าน >= 6 ตัวอักษร + Quick Login 4 บทบาท) กับ Admin Portal (/admin-login บังคับ Email+Password 8-10 ตัวอักษร ล็อก 5 นาทีเมื่อผิด 3 ครั้ง)
 * - รองรับระบบขนส่งห้องเย็น 2 แบบ (แช่เย็น 2–8°C และแช่แข็ง -18°C), แก้ไขโปรไฟล์ฟาร์มจริง, ค้นหาคนงานแยกทักษะ/อำเภอ/จังหวัด และสมัครงานทีมคนงานบันทึกลง DB ทันที
 * - ไม่มีระบบตัดบัตร/ชำระเงินออนไลน์ในเว็บ (ใช้ LINE OA / โทรศัพท์ และแจ้งอัปเกรดนอกระบบ)
 * - ใช้ Vector SVG Icons เท่านั้น (ห้ามใช้ Emoji เด็ดขาด)
 */

import { getState, saveState, buildCsv } from '../core/store.js';
import { calculateLandedCost } from '../core/landedCost.js';
import { formatBangkokDateTime } from '../core/datetime.js';
import { compressImageFile } from '../core/imageCompressor.js';
import { dispatchOrderConfirmationAlerts, dispatchColdChainTrackingNotify } from '../services/lineNotify.js';
import {
  getCurrentSessionUser,
  validateUserPassword,
  loginWithCredentials,
  quickDemoLogin,
  logout,
  generateLineOAuthState,
  saveLineOAuthState,
  buildLineLoginAuthorizeUrl,
  verifyAndCompleteLineLogin,
  completeLineOnboardingRegistration,
  loginExistingLineUser,
  persistUserAndRoleToSupabase,
} from '../core/auth.js';
import {
  submitFarmApdVerification,
  createBuyerDemand,
  requestBuyerProUpgrade,
  buildLineContactMessage,
  markNotificationsRead,
  addProvince,
  getSpecies,
} from '../core/workflow.js';
import {
  registerUser,
  logAdminEventToSupabase,
  createLot,
  createRFQ,
  updateDealStatus,
  createWorkforceBooking,
  saveCrewBookingResponse,
  saveHarvestWeighing,
  saveTransportQuote,
  saveDealReview,
  saveFarmApproval,
  saveBuyerProTier,
  saveReferencePrice,
  saveSystemSettings,
  updateFarmProfileInDb,
  submitWorkerApplicationInDb,
  syncFromSupabase,
  subscribeToRealtimeChanges,
  fetchLiveMocPricesFromSupabase,
  syncLiveMocPricesFromSource,
  saveLineOnboardingToSupabase,
  lookupLineUserInSupabaseClient,
  fetchProvincesFromSupabase,
} from '../services/db.js';
import { DEFAULT_LIVE_WHITELEG_PRICES } from '../data/mocPrices.js';
import { icon } from './icons.js';
import { HERO_MOTION_SLIDES, renderLandingPage } from './views_landing.js';
import { getMenusForUser, renderPortalContent } from './views_portal.js';
import { buildAssistantReply, renderChatbotWidget } from './chatbot.js';
import { renderProvinceCombobox, bindProvinceComboboxEvents } from './provinceCombobox.js';

const uiState = {
  heroSlideIdx: 0,
  publicFilters: {
    speciesId: 'all',
    provinceId: 'all',
    sizeBand: 'all',
    listingType: 'all',
    coldChainType: 'all',
    verifiedOnly: false,
    search: '',
  },
  priceFilter: { speciesId: 'whiteleg', period: 'daily_7', year: '2026', mode: 'wholesale' },
  liveMocPrices: {
    ...DEFAULT_LIVE_WHITELEG_PRICES,
    historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows,
    loading: false,
    fromSupabase: false,
  },
  pendingLotAction: null,
  pendingLineProfile: null,
  selectedLotId: null,
  orderDraft: {},
  crewFilters: { task: 'all', provinceId: 'all', district: '' },
  selectedBookingCrewId: '',
  chat: {
    open: false,
    messages: [
      {
        sender: 'bot',
        text: 'สวัสดีครับ ผู้ช่วย ShrimpMarket ยินดีให้บริการ สอบถามเรื่องไซซ์กุ้ง ราคากลางกระทรวงพาณิชย์ ขนส่งแช่เย็น/แช่แข็ง หรือวิธีสมัครงานทีมจับ-คัด-แพ็กได้เลยครับ',
      },
    ],
  },
  activeTab: null,
  filters: { speciesId: 'all', provinceId: 'all', coldChainType: 'all', search: '' },
  calc: {
    weightKg: 1000,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'bangkok',
    coldChainType: 'chilled',
    catchingMode: 'pond_lump',
    hasOwnWorkers: false,
    iceMode: 'range_brd',
    packagingType: 'foam',
    boxSizeKg: 30,
    transportMode: 'cold_truck',
    farmOwnTransportCost: 0,
    otherCost: 0,
    tempC: 3.5,
  },
  lockoutTimerId: null,
  sliderTimerId: null,
};

const ROLE_DISPLAY = {
  farmer: 'เกษตรกร / ฟาร์ม',
  buyer: 'ผู้ซื้อ',
  crew_leader: 'หัวหน้าทีมคนงาน',
  transport_provider: 'ผู้ขนส่งห้องเย็น',
  admin: 'ผู้ดูแลระบบ (Admin)',
  super_admin: 'เจ้าของโครงการ (Super Admin)',
};

function showToast(msg, type = 'info') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'success' ? 'toast--success' : type === 'danger' ? 'toast--danger' : ''}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function openModal(title, bodyHtml) {
  const modal = document.getElementById('appModal');
  const titleEl = document.getElementById('appModalTitle');
  const bodyEl = document.getElementById('appModalBody');
  if (!modal || !titleEl || !bodyEl) return;
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  modal.hidden = false;
}

function closeModal() {
  if (uiState.lockoutTimerId) {
    clearInterval(uiState.lockoutTimerId);
    uiState.lockoutTimerId = null;
  }
  const modal = document.getElementById('appModal');
  if (modal) modal.hidden = true;
}

function downloadCsvFile(filename, csvContent) {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function renderApp() {
  const root = document.getElementById('appRoot');
  if (!root) return;

  const state = getState();
  const user = getCurrentSessionUser();

  // หน้าสาธารณะก่อนเข้าสู่ระบบ
  if (!user) {
    root.innerHTML = renderLandingPage(state, uiState) + renderChatbotWidget(uiState.chat);
    startHeroMotionTimer();
    return;
  }

  stopHeroMotionTimer();

  const menus = getMenusForUser(user);
  if (!uiState.activeTab || !menus.some((m) => m.id === uiState.activeTab)) {
    uiState.activeTab = menus[0]?.id || null;
  }

  const unreadFarmerNotis =
    user.role === 'farmer'
      ? (state.notifications || []).filter((n) => (n.targetUserId === user.id || n.role === 'farmer') && !n.read).length
      : 0;

  const unreadBuyerNotis =
    user.role === 'buyer'
      ? (state.notifications || []).filter((n) => (n.targetUserId === user.id || (n.role === 'buyer' && !n.targetUserId)) && !n.read).length
      : 0;

  const roleLabel = user.role === 'buyer' ? `ผู้ซื้อ (${user.tier === 'pro' ? 'Pro' : 'Free'})` : ROLE_DISPLAY[user.role] || user.role;

  const sidebarItems = menus
    .map(
      (m) => `
      <button type="button" class="sidebar-item ${m.id === uiState.activeTab ? 'is-active' : ''}" data-portal-tab="${m.id}">
        ${icon(m.icon, 18)} <span>${m.label}</span>
        ${m.id === 'order_alerts' && unreadFarmerNotis > 0 ? `<span class="noti-pill">${unreadFarmerNotis}</span>` : ''}
        ${m.id === 'deals' && unreadBuyerNotis > 0 ? `<span class="noti-pill">${unreadBuyerNotis}</span>` : ''}
      </button>`
    )
    .join('');

  const bottomNavItems = menus
    .map(
      (m) => `
      <button type="button" class="bottom-nav-item ${m.id === uiState.activeTab ? 'is-active' : ''}" data-portal-tab="${m.id}">
        ${icon(m.icon, 18)} <span>${m.label}</span>
      </button>`
    )
    .join('');

  root.innerHTML = `
    <div class="portal-shell">
      <div class="portal-mobile-bar">
        <div class="brand-mark">
          <span class="brand-mark__icon">${icon('waves', 18)}</span>
          <span class="brand-mark__text">ShrimpMarket</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="badge badge--ocean">${roleLabel}</span>
          <button type="button" class="btn btn--outline btn--sm" data-action="logout" aria-label="ออกจากระบบ">${icon('log-out', 15)}</button>
        </div>
      </div>

      <aside class="portal-sidebar" aria-label="เมนูเฉพาะบทบาท">
        <div class="brand-mark">
          <span class="brand-mark__icon">${icon('waves', 20)}</span>
          <span class="brand-mark__text">ShrimpMarket</span>
        </div>

        <div class="sidebar-role-badge">
          <div class="sidebar-role-badge__role">${roleLabel}</div>
          <div class="sidebar-role-badge__name">${user.name}</div>
        </div>

        <nav class="sidebar-nav">${sidebarItems}</nav>

        <div class="sidebar-footer">
          <button type="button" class="btn btn--outline btn--block" data-action="logout">
            ${icon('log-out', 16)} <span>ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      <main class="portal-main">
        ${renderPortalContent(state, user, uiState.activeTab, uiState)}
      </main>

      <nav class="portal-bottom-nav" aria-label="เมนูมือถือเฉพาะบทบาท">${bottomNavItems}</nav>
    </div>
    ${renderChatbotWidget(uiState.chat)}
  `;
}

function startHeroMotionTimer() {
  if (uiState.sliderTimerId) return;
  uiState.sliderTimerId = setInterval(() => {
    if (getCurrentSessionUser()) {
      stopHeroMotionTimer();
      return;
    }
    uiState.heroSlideIdx = (uiState.heroSlideIdx + 1) % HERO_MOTION_SLIDES.length;
    document.querySelectorAll('.hero-motion-slide').forEach((el, idx) => {
      el.classList.toggle('is-active', idx === uiState.heroSlideIdx);
    });
    document.querySelectorAll('.slider-dot').forEach((el, idx) => {
      el.classList.toggle('is-active', idx === uiState.heroSlideIdx);
    });
  }, 6000);
}

function stopHeroMotionTimer() {
  if (uiState.sliderTimerId) {
    clearInterval(uiState.sliderTimerId);
    uiState.sliderTimerId = null;
  }
}

/**
 * เปิดหน้าต่างเข้าสู่ระบบและสมัครสมาชิกสำหรับผู้ใช้ทั่วไป (4 บทบาทหน้าบ้าน)
 */
function openAuthModal(defaultTab = 'login') {
  const state = getState();
  const provOpts = state.provinces.map((p) => `<option value="${p.id}">${p.nameTh}</option>`).join('');

  const html = `
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab ${defaultTab === 'login' ? 'is-active' : ''}" data-auth-switch="login">เข้าสู่ระบบ</button>
      <button type="button" class="auth-tab ${defaultTab === 'register' ? 'is-active' : ''}" data-auth-switch="register">สมัครสมาชิกใหม่</button>
    </div>

    <div class="line-oauth-block">
      <button type="button" id="lineOAuthLoginBtn" class="btn btn--line-oauth btn--block" data-action="line-oauth-login">
        ${icon('line', 20)} <span>เข้าสู่ระบบด้วย LINE</span>
      </button>
    </div>

    <div class="auth-divider" aria-hidden="true"><span>หรือดำเนินการต่อด้วยบัญชี ShrimpMarket</span></div>

    <div id="authErrorBox" class="alert alert--danger" hidden></div>

    <form id="loginForm" ${defaultTab === 'login' ? '' : 'hidden'}>
      <div class="form-group">
        <label class="form-label" for="loginUsername">อีเมล เบอร์โทรศัพท์ หรือชื่อผู้ใช้</label>
        <input id="loginUsername" class="form-control" autocomplete="username" placeholder="เช่น farmer01@shrimpmarket.th หรือ 081-456-7890" required />
      </div>
      <div class="form-group">
        <label class="form-label" for="loginPassword">รหัสผ่าน</label>
        <input id="loginPassword" class="form-control" type="password" autocomplete="current-password" minlength="6" required />
      </div>
      <button type="submit" class="btn btn--primary btn--block">${icon('log-in', 16)} <span>เข้าสู่ระบบ</span></button>

      <div style="margin-top:18px; padding-top:16px; border-top:1px solid var(--border-subtle);">
        <div style="font-size:0.8rem; font-weight:700; color:var(--ink-secondary); margin-bottom:6px;">
          เข้าสู่ระบบด่วนสำหรับทดสอบ (Quick Test Login)
        </div>
        <div class="demo-grid">
          <button type="button" class="demo-btn" data-demo-login="u_farmer_01">Farmer (เกษตรกร)<span>ฟาร์มบางปะกง</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_buyer_free">Buyer (ผู้ซื้อ)<span>ร้านอาหารริมทะเล</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_crew_01">Crew Leader (ทีมคนงาน)<span>ทีมจับกุ้งบางปะกง</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_transport_01">Transport (ขนส่งห้องเย็น)<span>อีสเทิร์น โคลด์เชน</span></button>
          <button type="button" class="demo-btn demo-btn--admin" data-demo-login="u_admin_01">
            Admin (ผู้ดูแลระบบ)<span>จัดการระบบ อนุมัติฟาร์ม และดู KPI</span>
          </button>
        </div>
      </div>
    </form>

    <form id="registerForm" ${defaultTab === 'register' ? '' : 'hidden'}>
      <div class="form-group">
        <label class="form-label" for="regRole">เลือกบทบาทการใช้งาน</label>
        <select id="regRole" class="form-control">
          <option value="farmer">เกษตรกร / ฟาร์มกุ้ง (Farmer)</option>
          <option value="buyer">ผู้ซื้อ / ร้านอาหาร / โรงแรม / แพ (Buyer)</option>
          <option value="crew_leader">หัวหน้าทีมคนงานจับ-คัด-แพ็ก (Crew Leader)</option>
          <option value="transport_provider">ผู้ให้บริการขนส่งห้องเย็น (Transport Provider)</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="regName">ชื่อ-นามสกุล หรือชื่อฟาร์ม/กิจการ</label>
        <input id="regName" class="form-control" required placeholder="เช่น ฟาร์มกุ้งฉะเชิงเทรา หรือ คุณสมชาย" />
      </div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="regContact">เบอร์โทรหรืออีเมล (ใช้เข้าสู่ระบบ)</label><input id="regContact" class="form-control" required placeholder="08x-xxx-xxxx หรือ email@..." /></div>
        <div class="form-group"><label class="form-label" for="regProvince">จังหวัด</label>${renderProvinceCombobox({ id: 'regProvince', provinces: state.provinces, selectedId: 'chachoengsao' })}</div>
      </div>
      <div class="form-group">
        <label class="form-label" for="regPassword">ตั้งรหัสผ่าน (ขั้นต่ำ 6 ตัวอักษร)</label>
        <input id="regPassword" class="form-control" type="password" minlength="6" required placeholder="อย่างน้อย 6 ตัวอักษร (ไม่มีช่องว่าง)" />
      </div>
      <div id="pwdRuleChecklist" class="pwd-rules">
        <div class="pwd-rule" data-rule="minLength">${icon('check-circle', 14)} <span>ความยาวอย่างน้อย 6 ตัวอักษรขึ้นไป</span></div>
        <div class="pwd-rule" data-rule="noSpace">${icon('check-circle', 14)} <span>ไม่มีช่องว่างในรหัสผ่าน</span></div>
      </div>
      <button type="submit" class="btn btn--coral btn--block">สมัครสมาชิกและเข้าสู่ระบบทันที</button>
    </form>
  `;

  openModal('เข้าสู่ระบบ / สมัครสมาชิก ShrimpMarket', html);
}

/**
 * เปิดหน้าต่างสมัครงานทีมคนงานจับ-คัด-แพ็ก (บันทึกลง state.crews และ Supabase ทันที)
 */
function openWorkerApplyModal() {
  const state = getState();
  const provOpts = state.provinces.map((p) => `<option value="${p.id}">${p.nameTh}</option>`).join('');

  const html = `
    <div class="alert alert--info" style="margin-bottom:14px;">
      ลงทะเบียนทีมคนงานระดับทีมตามมาตรฐาน PDPA เมื่อส่งใบสมัคร ข้อมูลทีมจะถูกบันทึกลงฐานข้อมูลเพื่อให้ฟาร์มค้นหาและจองงานได้ทันที
    </div>
    <form id="workerApplicationForm">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="waTeamName">ชื่อทีมคนงาน</label>
          <input id="waTeamName" class="form-control" placeholder="เช่น ทีมจับกุ้งพานทอง มืออาชีพ" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="waLeaderName">ชื่อหัวหน้าทีม</label>
          <input id="waLeaderName" class="form-control" placeholder="เช่น หัวหน้าทีม สมปอง" required />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="waPhone">เบอร์โทรติดต่อหัวหน้าทีม</label>
          <input id="waPhone" class="form-control" placeholder="08x-xxx-xxxx" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="waHeadcount">จำนวนสมาชิกในทีม (คน)</label>
          <input id="waHeadcount" class="form-control" type="number" min="1" max="50" value="6" required />
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="waProvinceId">จังหวัดที่รับงานหลัก</label>
          ${renderProvinceCombobox({ id: 'waProvinceId', provinces: state.provinces, selectedId: 'chachoengsao' })}
        </div>
        <div class="form-group">
          <label class="form-label" for="waDistrict">อำเภอที่รับงาน (คั่นด้วยลูกน้ำได้)</label>
          <input id="waDistrict" class="form-control" placeholder="เช่น บางปะกง, บ้านโพธิ์" required />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">ประเภทงานที่รับทำ (เลือกได้มากกว่า 1 อย่าง)</label>
        <div style="display:flex; flex-wrap:wrap; gap:14px; padding:10px 12px; background:var(--surface-soft, #F8FAFC); border-radius:var(--radius-sm); border:1px solid var(--border-subtle);">
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" name="waSkills" value="จับกุ้ง" checked /> <span>จับกุ้ง (Catching)</span></label>
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" name="waSkills" value="คัดไซซ์" checked /> <span>คัดไซซ์ (Sorting)</span></label>
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" name="waSkills" value="แพ็กสินค้า" checked /> <span>แพ็กสินค้า (Packing)</span></label>
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="waRateType">รูปแบบการคิดค่าแรง</label>
          <select id="waRateType" class="form-control">
            <option value="pond_lump">เหมาบ่อ (บาท/รอบ)</option>
            <option value="daily">รายวัน (บาท/คน/วัน)</option>
            <option value="per_kg">ตามน้ำหนัก (บาท/กก.)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="waRateAmount">อัตราค่าแรงอ้างอิง (บาท)</label>
          <input id="waRateAmount" class="form-control" type="number" min="1" value="5000" required />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="waEquipment">อุปกรณ์ที่มี (ไม่บังคับ)</label>
        <input id="waEquipment" class="form-control" placeholder="เช่น อวนลาก ตาชั่งดิจิทัล ถังน็อกน้ำแข็ง" />
      </div>
      <div class="action-row" style="justify-content:flex-end;">
        <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
        <button type="submit" class="btn btn--coral">${icon('user-plus', 16)} <span>ส่งใบสมัครทีมคนงาน</span></button>
      </div>
    </form>
  `;

  openModal('สมัครงานทีมจับ-คัด-แพ็ก (ShrimpMarket Crew Network)', html);
}

/**
 * เปิดหน้าต่างติดต่อ Admin ผ่าน LINE OA / โทรศัพท์ (สำหรับอัปเกรด Pro นอกระบบ)
 */
function openAdminLineModal() {
  const user = getCurrentSessionUser();
  const text = [
    'แจ้งความประสงค์อัปเกรดสมาชิก Buyer Pro (ShrimpMarket)',
    `ชื่อผู้ซื้อ: ${user?.name || '-'}`,
    `บัญชี: ${user?.id || '-'}`,
    'ต้องการยืนยันเปิดสิทธิ์ Buyer Pro นอกระบบผ่านทีมแอดมิน',
  ].join('\n');

  openModal(
    'ติดต่อทีมแอดมินทาง LINE OA หรือ โทรศัพท์',
    `
      <div class="alert alert--info">
        แพลตฟอร์มไม่มีระบบตัดบัตรหรือรับชำระเงินออนไลน์ในเว็บ คัดลอกข้อความด้านล่างส่งให้ทีมแอดมินทาง <strong>LINE OA: @shrimpmarket_oa</strong> หรือโทร <strong>02-000-1122</strong> เพื่อยืนยันเปิดสิทธิ์ Buyer Pro
      </div>
      <div class="form-group"><label class="form-label">ข้อความแจ้งอัปเกรดอัตโนมัติ</label><textarea id="lineCopyTextarea" class="form-control" rows="5" readonly>${text}</textarea></div>
      <div class="action-row">
        <button type="button" class="btn btn--line" id="copyLineMsgBtn">${icon('message-square', 16)} <span>คัดลอกข้อความส่ง LINE OA</span></button>
        <a class="btn btn--primary" href="tel:020001122">${icon('phone', 16)} <span>โทร 02-000-1122</span></a>
      </div>
    `
  );
}

/**
 * เปิดหน้าต่างเข้าสู่ระบบเฉพาะผู้ดูแลระบบ (Admin & Super Admin Portal)
 */
function openAdminLoginModal() {
  const html = `
    <div class="alert alert--info" style="margin-bottom:14px;">
      <strong>ช่องทางเฉพาะผู้ดูแลระบบ (Admin / Super Admin)</strong><br />
      กรุณาเข้าสู่ระบบด้วยอีเมลและรหัสผ่าน (8–10 ตัวอักษร พร้อมอักขระพิเศษ) หากกรอกผิด 3 ครั้งระบบจะล็อกชั่วคราว 5 นาที
    </div>
    <div id="authErrorBox" class="alert alert--danger" hidden></div>
    <form id="adminLoginForm">
      <div class="form-group">
        <label class="form-label" for="adminEmail">อีเมลผู้ดูแลระบบ (Email)</label>
        <input id="adminEmail" class="form-control" type="email" autocomplete="username" placeholder="admin@shrimpmarket.th" required />
      </div>
      <div class="form-group">
        <label class="form-label" for="adminPassword">รหัสผ่านผู้ดูแลระบบ (8–10 ตัวอักษร)</label>
        <input id="adminPassword" class="form-control" type="password" autocomplete="current-password" minlength="8" maxlength="10" required />
      </div>
      <button type="submit" class="btn btn--primary btn--block">${icon('shield-check', 16)} <span>เข้าสู่ระบบ Admin Portal</span></button>
    </form>
  `;
  openModal('Admin Portal — เข้าสู่ระบบผู้ดูแลระบบ', html);
}

function showAuthError(msg, lockedUntil = null) {
  const box = document.getElementById('authErrorBox');
  if (!box) return;
  if (uiState.lockoutTimerId) {
    clearInterval(uiState.lockoutTimerId);
    uiState.lockoutTimerId = null;
  }
  box.hidden = false;
  box.textContent = msg;

  if (lockedUntil) {
    uiState.lockoutTimerId = setInterval(() => {
      const rem = Math.ceil((lockedUntil - Date.now()) / 1000);
      if (rem <= 0) {
        clearInterval(uiState.lockoutTimerId);
        uiState.lockoutTimerId = null;
        box.textContent = 'ครบกำหนดเวลาล็อกแล้ว สามารถลองเข้าสู่ระบบใหม่ได้';
        return;
      }
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      box.textContent = `บัญชีถูกล็อกชั่วคราวเนื่องจากกรอกรหัสผ่านผิดครบ 3 ครั้ง กรุณารออีก ${mm}:${ss} นาที`;
    }, 1000);
  }
}

function renderOrderNowCostHtml(lot, { volumeKg, destinationProvinceId, coldChainType, transportMode }) {
  const state = getState();
  const parsedKg = Number(volumeKg);
  const safeKg = Math.max(lot.moqKg || 50, Number.isFinite(parsedKg) && parsedKg > 0 ? parsedKg : (lot.moqKg || 200));
  const unitPrice = Number.isFinite(Number(lot.farmPricePerKg)) ? Number(lot.farmPricePerKg) : 150;
  const lc = calculateLandedCost(
    {
      weightKg: safeKg,
      farmPricePerKg: unitPrice,
      originProvinceId: lot.provinceId,
      destinationProvinceId: destinationProvinceId || 'bangkok',
      coldChainType: coldChainType === 'frozen' ? 'frozen' : 'chilled',
      transportMode: transportMode || 'cold_truck',
    },
    state
  );
  const shrimpTotal = Math.round(safeKg * unitPrice);
  const laborLow = (lc.breakdown || [])
    .filter((b) => ['catching', 'sorting', 'packing'].includes(b.key))
    .reduce((acc, b) => acc + Number(b.low || 0), 0);
  const laborHigh = (lc.breakdown || [])
    .filter((b) => ['catching', 'sorting', 'packing'].includes(b.key))
    .reduce((acc, b) => acc + Number(b.high || 0), 0);
  const logisticsLow = (lc.breakdown || [])
    .filter((b) => ['ice', 'packaging', 'transport'].includes(b.key))
    .reduce((acc, b) => acc + Number(b.low || 0), 0);
  const logisticsHigh = (lc.breakdown || [])
    .filter((b) => ['ice', 'packaging', 'transport'].includes(b.key))
    .reduce((acc, b) => acc + Number(b.high || 0), 0);

  const landedLow = Number.isFinite(lc.landedCostLow) ? lc.landedCostLow.toFixed(2) : unitPrice.toFixed(2);
  const landedHigh = Number.isFinite(lc.landedCostHigh) ? lc.landedCostHigh.toFixed(2) : unitPrice.toFixed(2);
  const totalLow = Math.round(Number.isFinite(lc.totalCostLow) ? lc.totalCostLow : shrimpTotal);
  const totalHigh = Math.round(Number.isFinite(lc.totalCostHigh) ? lc.totalCostHigh : shrimpTotal);
  const isAlert = lc.freshness?.isAlert;

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
      <strong style="font-size:0.88rem; color:var(--ink-primary);">สรุปยอด Landed Cost ถึงปลายทาง (รวมหน้าฟาร์ม + แรงงาน + ขนส่ง)</strong>
      <span class="badge ${isAlert ? 'badge--warning' : 'badge--green'}">${lc.distanceKm} กม. • ~${lc.transitHours} ชม.</span>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:0.82rem;">
      <div>ราคาหน้าฟาร์ม (${safeKg.toLocaleString()} กก.): <strong>${shrimpTotal.toLocaleString()} บาท</strong></div>
      <div>ค่าแรงจับ-คัด-แพ็ก: <strong>${Math.round(laborLow).toLocaleString()}–${Math.round(laborHigh).toLocaleString()} บาท</strong></div>
      <div>ค่าขนส่งห้องเย็น/น้ำแข็ง/กล่อง: <strong>${Math.round(logisticsLow).toLocaleString()}–${Math.round(logisticsHigh).toLocaleString()} บาท</strong></div>
      <div>ต้นทุนเฉลี่ยถึงปลายทาง: <strong style="color:var(--coral);">${landedLow} – ${landedHigh} บ./กก.</strong></div>
      <div style="grid-column:1 / -1; padding-top:6px; border-top:1px dashed var(--border-subtle);">
        ยอดรวม Landed Cost ถึงปลายทาง: <strong class="text-ocean" style="font-size:0.95rem;">${totalLow.toLocaleString()} – ${totalHigh.toLocaleString()} บาท</strong>
        <span class="text-xs text-muted"> (${coldChainType === 'frozen' ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C'})</span>
      </div>
    </div>
    ${isAlert ? `<div class="text-xs" style="margin-top:6px; color:#B45309; font-weight:600;">${lc.freshness.title}</div>` : ''}
  `;
}

function updateOrderNowCostPreview() {
  const form = document.getElementById('orderNowSubmitForm');
  const box = document.getElementById('orderNowCostPreview');
  if (!form || !box) return;
  const lot = getState().lots.find((l) => l.id === form.dataset.lotId);
  if (!lot) return;
  box.innerHTML = renderOrderNowCostHtml(lot, {
    volumeKg: document.getElementById('orderNowVolumeKg')?.value,
    destinationProvinceId: document.getElementById('orderNowDestProv')?.value,
    coldChainType: document.getElementById('orderNowColdChain')?.value,
    transportMode: document.getElementById('orderNowTransportMode')?.value,
  });
}

function openOrderConfirmedModal(deal, kind = 'order') {
  const state = getState();
  const text = buildLineContactMessage(state, deal);
  const titleText = kind === 'rfq' ? 'ส่งคำขอใบเสนอราคา (RFQ) สำเร็จแล้ว' : 'ยืนยันคำสั่งซื้อสำเร็จแล้ว';
  const descText =
    kind === 'rfq'
      ? `บันทึกคำขอใบเสนอราคา <strong>${deal.id}</strong> ลงฐานข้อมูลและส่งแจ้งเตือนไปฝั่งฟาร์ม <strong>${deal.farmerName}</strong> เรียบร้อยแล้ว`
      : `บันทึกคำสั่งซื้อ <strong>${deal.id}</strong> หักสต็อกจองลงฐานข้อมูลและส่งแจ้งเตือนไปฝั่งฟาร์ม <strong>${deal.farmerName}</strong> เรียบร้อยแล้ว`;

  openModal(
    titleText,
    `
      <div class="alert alert--success" style="margin-bottom:14px;">
        ${descText}<br />
        <span class="text-xs">ไม่มีการตัดบัตรออนไลน์ — สามารถติดต่อฟาร์มผ่าน LINE OA หรือโทรศัพท์ได้ทันทีด้านล่าง</span>
      </div>
      <div class="form-group">
        <label class="form-label">ข้อความสรุปรายการสำหรับส่งให้ฟาร์มทาง LINE OA</label>
        <textarea id="lineCopyTextarea" class="form-control" rows="6" readonly>${text}</textarea>
      </div>
      <div class="action-row" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn--line" id="copyLineMsgBtn">${icon('message-square', 16)} <span>คัดลอกข้อความส่ง LINE</span></button>
          <a class="btn btn--primary" href="tel:${deal.farmerPhone || '0814567890'}">${icon('phone', 16)} <span>โทร ${deal.farmerPhone || '081-456-7890'}</span></a>
        </div>
        <button type="button" class="btn btn--outline" data-action="close-modal">ปิดหน้าต่าง</button>
      </div>
    `
  );
}

function openOrderNowModal(lotId) {
  const state = getState();
  const user = getCurrentSessionUser();
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot || !user) return;
  const sp = getSpecies(lot.speciesId);
  const avail = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
  const defaultVol = Math.min(avail, Math.max(lot.moqKg, 300));
  const defaultDest = user.provinceId || 'bangkok';
  const defaultCold = lot.coldChainType === 'frozen' ? 'frozen' : 'chilled';
  const provOpts = state.provinces.map((p) => `<option value="${p.id}" ${p.id === defaultDest ? 'selected' : ''}>${p.nameTh}</option>`).join('');

  const costPreviewHtml = renderOrderNowCostHtml(lot, {
    volumeKg: defaultVol,
    destinationProvinceId: defaultDest,
    coldChainType: defaultCold,
    transportMode: 'cold_truck',
  });

  openModal(
    `สั่งซื้อเลย & คำนวณต้นทุนถึงมือ — ${lot.farmerName}`,
    `
      <p class="text-sm text-muted" style="margin:0 0 12px;">
        <strong>${sp.nameTh}</strong> (${lot.sizeLabel}) • ราคาหน้าฟาร์ม <strong>${lot.farmPricePerKg.toLocaleString()} บ./กก.</strong> • คงเหลือ <strong>${avail.toLocaleString()} กก.</strong>
      </p>
      <form id="orderNowSubmitForm" data-lot-id="${lot.id}">
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="orderNowVolumeKg">จำนวนที่สั่งซื้อ (กก. — ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.)</label>
            <input id="orderNowVolumeKg" class="form-control" type="number" min="${lot.moqKg}" max="${avail}" value="${defaultVol}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="orderNowDestProv">จังหวัดปลายทาง</label>
            ${renderProvinceCombobox({ id: 'orderNowDestProv', provinces: state.provinces, selectedId: defaultDest })}
          </div>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="orderNowColdChain">ประเภทขนส่งห้องเย็น</label>
            <select id="orderNowColdChain" class="form-control">
              <option value="chilled" ${defaultCold === 'chilled' ? 'selected' : ''}>แช่เย็น (2–8°C)</option>
              <option value="frozen" ${defaultCold === 'frozen' ? 'selected' : ''}>แช่แข็ง (-18°C ส่งระยะไกล)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="orderNowTransportMode">รูปแบบการขนส่ง</label>
            <select id="orderNowTransportMode" class="form-control">
              <option value="cold_truck">รถห้องเย็นเหมา/รวมเที่ยว</option>
              <option value="chilled_parcel">พัสดุแช่เย็นตามน้ำหนัก</option>
              <option value="farm_own">รถฟาร์มส่งเอง</option>
            </select>
          </div>
        </div>
        <div id="orderNowCostPreview" style="background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:var(--radius-sm, 8px); padding:12px; margin-bottom:12px;">
          ${costPreviewHtml}
        </div>
        <div class="form-group">
          <label class="form-label" for="orderNowNote">หมายเหตุถึงฟาร์ม (ไม่บังคับ)</label>
          <input id="orderNowNote" class="form-control" placeholder="เช่น ต้องการรับช่วงเช้า 06:00 น. / คัดเปลือกแข็ง" />
        </div>
        <div class="text-xs text-muted" style="margin-bottom:12px;">
          ติดต่อฟาร์มผ่าน LINE OA / โทรศัพท์ (ไม่มีตัดบัตรออนไลน์) • ยืนยันแล้วบันทึกลงระบบและแจ้งเตือนฟาร์มทันที
        </div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--orange">${icon('check-circle', 16)} <span>Buy Now — ยืนยันคำสั่งซื้อ</span></button>
        </div>
      </form>
    `
  );
}

function openRfqModal(lotId) {
  const state = getState();
  const user = getCurrentSessionUser();
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot || !user) return;
  const sp = getSpecies(lot.speciesId);
  const avail = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
  const provOpts = state.provinces.map((p) => `<option value="${p.id}" ${p.id === user.provinceId ? 'selected' : ''}>${p.nameTh}</option>`).join('');
  const defaultCold = lot.coldChainType === 'frozen' ? 'frozen' : 'chilled';
  const defaultDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  openModal(
    `ขอใบเสนอราคา (RFQ) — ${lot.farmerName}`,
    `
      <p class="text-sm text-muted" style="margin:0 0 12px;">
        <strong>${sp.nameTh}</strong> (${lot.sizeLabel}) • ราคาหน้าฟาร์ม <strong>${lot.farmPricePerKg.toLocaleString()} บ./กก.</strong> • คงเหลือ <strong>${avail.toLocaleString()} กก.</strong>
      </p>
      <form id="rfqSubmitForm" data-lot-id="${lot.id}">
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="rfqVolumeKg">ปริมาณที่ต้องการ (กก. — ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.)</label>
            <input id="rfqVolumeKg" class="form-control" type="number" min="${lot.moqKg}" max="${avail}" value="${Math.min(avail, Math.max(lot.moqKg, 500))}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="rfqDeliveryDate">วันรับสินค้าที่ต้องการ</label>
            <input id="rfqDeliveryDate" class="form-control" type="date" value="${defaultDate}" required />
          </div>
        </div>
        <div class="form-group"><label class="form-label" for="rfqDestProv">จังหวัดปลายทาง</label>${renderProvinceCombobox({ id: 'rfqDestProv', provinces: state.provinces, selectedId: user.provinceId || 'chachoengsao' })}</div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="rfqColdChainType">ประเภทห้องเย็น</label>
            <select id="rfqColdChainType" class="form-control">
              <option value="chilled" ${defaultCold === 'chilled' ? 'selected' : ''}>แช่เย็น (2–8°C)</option>
              <option value="frozen" ${defaultCold === 'frozen' ? 'selected' : ''}>แช่แข็ง (-18°C ส่งระยะไกล)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label" for="rfqTransportMode">วิธีขนส่งที่ต้องการคำนวณแนบ RFQ</label><select id="rfqTransportMode" class="form-control"><option value="cold_truck">รถห้องเย็นเหมา/รวมเที่ยว</option><option value="chilled_parcel">พัสดุแช่เย็นตามน้ำหนัก</option><option value="farm_own">รถฟาร์มส่งเอง</option></select></div>
        </div>
        <div class="form-group"><label class="form-label" for="rfqNote">หมายเหตุต่อรองราคา / เงื่อนไขเพิ่มเติม</label><input id="rfqNote" class="form-control" placeholder="เช่น ขอราคาพิเศษเหมาล็อต หรือต้องการรับช่วงเช้า 06:00 น." /></div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--primary">${icon('file-text', 15)} <span>ส่งคำขอใบเสนอราคา (RFQ)</span></button>
        </div>
      </form>
    `
  );
}

function openLineContactModal(dealOrLot) {
  const state = getState();
  const text = buildLineContactMessage(state, dealOrLot);
  openModal(
    'ติดต่อฟาร์มผ่าน LINE OA หรือ โทรศัพท์',
    `
      <div class="alert alert--info">การเจรจาและการชำระเงินเกิดนอกระบบ (ไม่มีระบบตัดบัตรออนไลน์ในเว็บ) คัดลอกข้อความสรุปรายการด้านล่างเพื่อส่งให้ฟาร์มทาง LINE ได้ทันที</div>
      <div class="form-group"><label class="form-label">ข้อความสรุปอัตโนมัติ</label><textarea id="lineCopyTextarea" class="form-control" rows="7" readonly>${text}</textarea></div>
      <div class="action-row">
        <button type="button" class="btn btn--line" id="copyLineMsgBtn">${icon('message-square', 16)} <span>คัดลอกข้อความส่ง LINE</span></button>
        <a class="btn btn--primary" href="tel:${dealOrLot.farmerPhone || '0814567890'}">${icon('phone', 16)} <span>โทร ${dealOrLot.farmerPhone || '081-456-7890'}</span></a>
      </div>
    `
  );
}

function openReceiveModal(dealId) {
  const state = getState();
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return;
  const sp = getSpecies(deal.speciesId);
  const isFrozen = deal.coldChainType === 'frozen';
  openModal(
    `ตรวจรับสินค้าปลายทางและปิดดีล (${deal.id})`,
    `
      <form id="receiveDealForm" data-deal-id="${deal.id}">
        <div class="form-group"><label class="form-label">น้ำหนักรับจริงปลายทาง (กก.) — ยอดส่ง ${deal.actualWeighedKg || deal.volumeKg} กก.</label><input id="recWeightKg" class="form-control" type="number" step="0.5" value="${Math.round((deal.actualWeighedKg || deal.volumeKg) * 0.98)}" required /></div>
        <div class="form-group"><label class="form-label">อุณหภูมิที่ตรวจวัด (°C, เกณฑ์ ${isFrozen ? 'แช่แข็ง <= -18°C' : 'แช่เย็น 2–8°C'})</label><input id="recTempC" class="form-control" type="number" step="0.1" value="${deal.recordedTempC ?? (isFrozen ? -18 : 3.4)}" required /></div>
        <div class="form-group"><label class="form-label">เลขที่เอกสาร APD${sp.isMarine ? ' (บังคับสำหรับกุ้งทะเล BR-19)' : ' (ถ้ามี)'}</label><input id="recApdNumber" class="form-control" placeholder="เช่น APD-69-008812" ${sp.isMarine && state.systemSettings.apdMandatoryEnabled ? 'required' : ''} /></div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--coral">ยืนยันตรวจรับและปิดดีล</button>
        </div>
      </form>
    `
  );
}

function openReviewModal(dealId) {
  openModal(
    `ตรวจรับและให้คะแนนรีวิว 3 ฝ่าย (${dealId})`,
    `
      <form id="dealReviewForm" data-deal-id="${dealId}">
        <div class="grid-3">
          <div class="form-group"><label class="form-label">ดาวฟาร์ม (1–5 ดาว)</label><input id="revFarmScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
          <div class="form-group"><label class="form-label">ดาวทีมคนงาน (1–5 ดาว)</label><input id="revCrewScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
          <div class="form-group"><label class="form-label">ดาวผู้ขนส่ง (1–5 ดาว)</label><input id="revTransportScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
        </div>
        <div class="form-group">
          <label class="form-label" for="revComment">เขียนรีวิวคุณภาพกุ้งและการขนส่ง</label>
          <textarea id="revComment" class="form-control" rows="3" placeholder="เช่น กุ้งสดตรงไซซ์ อุณหภูมิห้องเย็นคงที่ ส่งตรงเวลา"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="reviewPhotoInput">แนบรูปภาพตรวจรับสินค้า (ระบบบีบอัดอัตโนมัติด้วย HTML5 Canvas ให้เหลือ 3–5 MB)</label>
          <input id="reviewPhotoInput" class="form-control" type="file" accept="image/*" />
          <input id="revPhotoDataUrl" type="hidden" value="" />
          <input id="revPhotoSizeMB" type="hidden" value="" />
          <div id="reviewPhotoStatus" class="text-xs text-muted" style="margin-top:6px;">รองรับไฟล์ JPG, PNG, WebP (บีบอัดอัตโนมัติก่อนอัปโหลด)</div>
          <img id="reviewPhotoPreview" class="review-photo-preview" alt="ภาพตัวอย่างตรวจรับสินค้า" hidden />
        </div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--orange">${icon('star', 15)} <span>ส่งคะแนนรีวิวและรูปภาพ</span></button>
        </div>
      </form>
    `
  );
}

function syncCalculatorFromForm() {
  const mode = document.getElementById('calcCatchingMode')?.value || 'pond_lump';
  uiState.calc = {
    ...uiState.calc,
    weightKg: Number(document.getElementById('calcWeightKg')?.value || 1000),
    farmPricePerKg: Number(document.getElementById('calcFarmPrice')?.value || 150),
    originProvinceId: document.getElementById('calcOriginProv')?.value || 'chachoengsao',
    destinationProvinceId: document.getElementById('calcDestProv')?.value || 'bangkok',
    catchingMode: mode,
    hasOwnWorkers: mode === 'own',
    iceMode: document.getElementById('calcIceMode')?.value || 'range_brd',
    packagingType: document.getElementById('calcPackagingType')?.value || 'foam',
    boxSizeKg: Number(document.getElementById('calcBoxSizeKg')?.value || 30),
    transportMode: document.getElementById('calcTransportMode')?.value || 'cold_truck',
    farmOwnTransportCost: Number(document.getElementById('calcFarmOwnFee')?.value || 0),
    otherCost: Number(document.getElementById('calcOtherCost')?.value || 0),
    tempC: document.getElementById('calcTempC')?.value ?? (uiState.calc.coldChainType === 'frozen' ? -18 : 3.5),
  };
}

function resumePendingLotAction(loggedInUser) {
  const pending = uiState.pendingLotAction;
  uiState.pendingLotAction = null;
  if (!pending || !loggedInUser) return;
  if (loggedInUser.role !== 'buyer') return;
  if (pending.type === 'order') openOrderNowModal(pending.lotId);
  else if (pending.type === 'rfq') openRfqModal(pending.lotId);
}

function showChartPointTooltip(pointEl) {
  const wrap = document.getElementById('mocChartWrap');
  const svg = document.getElementById('mocPriceSvg');
  const tooltip = document.getElementById('mocChartTooltip');
  const crosshair = document.getElementById('mocChartCrosshair');
  if (!wrap || !svg || !tooltip || !pointEl) return;

  const dateLabel = pointEl.dataset.date || '';
  const seriesLabel = pointEl.dataset.series || '';
  const color = pointEl.dataset.color || '#0F4C81';
  const wholesale = Number(pointEl.dataset.wholesale || 0);
  const retail = Number(pointEl.dataset.retail || 0);
  const changeRaw = pointEl.dataset.change;
  const hasChange = changeRaw !== '' && changeRaw !== undefined && Number.isFinite(Number(changeRaw));
  const changeNum = hasChange ? Number(changeRaw) : 0;
  const changeText = !hasChange
    ? 'งวดเริ่มต้น'
    : changeNum > 0
      ? `+${changeNum.toFixed(1)}%`
      : `${changeNum.toFixed(1)}%`;
  const changeColor = !hasChange ? '#94A3B8' : changeNum > 0 ? '#16A34A' : changeNum < 0 ? '#DC2626' : '#64748B';

  const svgX = Number(pointEl.dataset.x || 0);
  const svgY = Number(pointEl.dataset.y || 0);
  if (crosshair) {
    crosshair.setAttribute('x1', svgX.toFixed(1));
    crosshair.setAttribute('x2', svgX.toFixed(1));
    crosshair.style.display = 'block';
  }

  tooltip.innerHTML = `
    <div class="moc-chart-tooltip__date">${dateLabel}</div>
    <div class="moc-chart-tooltip__series">
      <span style="width:9px; height:9px; border-radius:50%; background:${color}; display:inline-block; flex-shrink:0;"></span>
      <span>${seriesLabel}</span>
    </div>
    <div class="moc-chart-tooltip__row"><span>ราคาค้าส่ง</span><strong>${wholesale.toLocaleString()} บ./กก.</strong></div>
    <div class="moc-chart-tooltip__row"><span>ราคาค้าปลีก</span><strong style="color:#FB923C;">${retail.toLocaleString()} บ./กก.</strong></div>
    <div class="moc-chart-tooltip__row"><span>เทียบงวดก่อน</span><strong style="color:${changeColor};">${changeText}</strong></div>
  `;
  tooltip.hidden = false;

  // คำนวณตำแหน่ง tooltip ให้อยู่ในกรอบกราฟเสมอ (รองรับทั้งเดสก์ท็อปและมือถือ)
  const wrapRect = wrap.getBoundingClientRect();
  const ptRect = pointEl.getBoundingClientRect();
  const relX = ptRect.left + ptRect.width / 2 - wrapRect.left + wrap.scrollLeft;
  const relY = ptRect.top - wrapRect.top;
  const tipW = tooltip.offsetWidth || 195;
  const tipH = tooltip.offsetHeight || 115;
  const maxLeft = Math.max(8, wrap.scrollWidth - tipW - 8);
  const left = Math.min(maxLeft, Math.max(8, relX - tipW / 2));
  const top = relY > tipH + 16 ? relY - tipH - 12 : relY + 18;
  tooltip.style.left = `${left.toFixed(0)}px`;
  tooltip.style.top = `${Math.max(6, top).toFixed(0)}px`;
}

function hideChartPointTooltip() {
  const tooltip = document.getElementById('mocChartTooltip');
  const crosshair = document.getElementById('mocChartCrosshair');
  if (tooltip) tooltip.hidden = true;
  if (crosshair) crosshair.style.display = 'none';
}

function bindEvents() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      hideChartPointTooltip();
    }
  });

  // Interactive Chart Tooltip (Desktop Hover + Keyboard Focus + Mobile Touch)
  document.addEventListener('mouseover', (e) => {
    const pt = e.target.closest?.('[data-chart-point]');
    if (pt) {
      showChartPointTooltip(pt);
    } else if (!e.target.closest?.('#mocPriceSvg') && !e.target.closest?.('#mocChartTooltip')) {
      hideChartPointTooltip();
    }
  });

  document.addEventListener('focusin', (e) => {
    const pt = e.target.closest?.('[data-chart-point]');
    if (pt) showChartPointTooltip(pt);
  });

  document.addEventListener(
    'touchstart',
    (e) => {
      const pt = e.target.closest?.('[data-chart-point]');
      if (pt) {
        showChartPointTooltip(pt);
      } else if (!e.target.closest?.('#mocChartWrap')) {
        hideChartPointTooltip();
      }
    },
    { passive: true }
  );

  document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'appModal') {
      closeModal();
      return;
    }

    const tabBtn = e.target.closest('[data-portal-tab]');
    if (tabBtn) {
      uiState.activeTab = tabBtn.dataset.portalTab;
      renderApp();
      return;
    }

    const authSwitch = e.target.closest('[data-auth-switch]');
    if (authSwitch) {
      const target = authSwitch.dataset.authSwitch;
      document.querySelectorAll('[data-auth-switch]').forEach((b) => b.classList.toggle('is-active', b.dataset.authSwitch === target));
      const lf = document.getElementById('loginForm');
      const rf = document.getElementById('registerForm');
      const err = document.getElementById('authErrorBox');
      if (lf) lf.hidden = target !== 'login';
      if (rf) rf.hidden = target !== 'register';
      if (err) err.hidden = true;
      return;
    }

    const chartPt = e.target.closest?.('[data-chart-point]');
    if (chartPt) {
      showChartPointTooltip(chartPt);
      return;
    }

    const demoBtn = e.target.closest('[data-demo-login]');
    if (demoBtn) {
      const res = quickDemoLogin(demoBtn.dataset.demoLogin);
      if (res.ok) {
        closeModal();
        uiState.activeTab = null;
        showToast(`เข้าสู่ระบบสำเร็จ: ${res.user.name}`, 'success');
        renderApp();
        resumePendingLotAction(res.user);
      } else {
        showAuthError(res.error);
      }
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) {
      if (e.target.id === 'copyLineMsgBtn' || e.target.closest('#copyLineMsgBtn')) {
        const ta = document.getElementById('lineCopyTextarea');
        if (ta) {
          ta.select();
          try { navigator.clipboard?.writeText(ta.value); } catch {}
          showToast('คัดลอกข้อความสำหรับส่ง LINE OA เรียบร้อยแล้ว', 'success');
        }
      }
      return;
    }

    const action = actionEl.dataset.action;
    const state = getState();
    const user = getCurrentSessionUser();

    if (action === 'open-auth') {
      uiState.pendingLotAction = null;
      openAuthModal(actionEl.dataset.authTab || 'login');
    } else if (action === 'order-now') {
      const lotId = actionEl.dataset.lotId;
      if (!user) {
        uiState.pendingLotAction = { type: 'order', lotId };
        showToast('กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อนสั่งซื้อ', 'info');
        openAuthModal('login');
      } else {
        openOrderNowModal(lotId);
      }
    } else if (action === 'request-rfq') {
      const lotId = actionEl.dataset.lotId;
      if (!user) {
        uiState.pendingLotAction = { type: 'rfq', lotId };
        showToast('กรุณาเข้าสู่ระบบหรือสมัครสมาชิกเพื่อส่งคำขอใบเสนอราคา (RFQ)', 'info');
        openAuthModal('login');
      } else {
        openRfqModal(lotId);
      }
    } else if (action === 'open-worker-apply') {
      openWorkerApplyModal();
    } else if (action === 'contact-admin-line') {
      openAdminLineModal();
    } else if (action === 'close-modal') {
      closeModal();
    } else if (action === 'logout') {
      logout();
      uiState.activeTab = null;
      uiState.selectedLotId = null;
      showToast('ออกจากระบบเรียบร้อยแล้ว', 'success');
      renderApp();
    } else if (action === 'hero-slide-to') {
      uiState.heroSlideIdx = Number(actionEl.dataset.slide || 0);
      renderApp();
    } else if (action === 'pub-cat') {
      uiState.publicFilters.speciesId = actionEl.dataset.species || 'all';
      renderApp();
      const target = document.getElementById('pilot-lots');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (action === 'pub-reset-filters') {
      uiState.publicFilters = {
        speciesId: 'all',
        provinceId: 'all',
        sizeBand: 'all',
        listingType: 'all',
        coldChainType: 'all',
        verifiedOnly: false,
        search: '',
      };
      renderApp();
    } else if (action === 'reset-crew-filters') {
      uiState.crewFilters = { task: 'all', provinceId: 'all', district: '' };
      renderApp();
    } else if (action === 'select-crew-for-booking') {
      uiState.selectedBookingCrewId = actionEl.dataset.crewId || '';
      renderApp();
      const formEl = document.getElementById('farmerBookCrewForm');
      if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (action === 'calc-cold-chain') {
      const nextCold = actionEl.dataset.coldChain === 'frozen' ? 'frozen' : 'chilled';
      uiState.calc.coldChainType = nextCold;
      uiState.calc.tempC = nextCold === 'frozen' ? -18 : 3.5;
      renderApp();
    } else if (action === 'select-buyer-lot') {
      uiState.selectedLotId = actionEl.dataset.lotId;
      uiState.orderDraft = {};
      renderApp();
    } else if (action === 'close-buyer-lot') {
      uiState.selectedLotId = null;
      uiState.orderDraft = {};
      renderApp();
    } else if (action === 'toggle-chat') {
      uiState.chat.open = !uiState.chat.open;
      renderApp();
    } else if (action === 'chat-quick') {
      const prompt = actionEl.dataset.prompt || '';
      if (prompt) {
        uiState.chat.messages.push({ sender: 'user', text: prompt });
        uiState.chat.messages.push({ sender: 'bot', text: buildAssistantReply(prompt) });
        renderApp();
        const box = document.getElementById('chatbotMessages');
        if (box) box.scrollTop = box.scrollHeight;
      }
    } else if (action === 'mark-notis-read') {
      markNotificationsRead(user);
      showToast('ทำเครื่องหมายว่าอ่านการแจ้งเตือนทั้งหมดแล้ว', 'success');
      renderApp();
    } else if (action === 'open-admin-login') {
      e.preventDefault();
      openAdminLoginModal();
    } else if (action === 'line-oauth-login') {
      startLineOAuthLogin();
    } else if (action === 'refresh-moc-prices') {
      handleRefreshMocPrices();
    } else if (action === 'calc-lot') {
      const lot = state.lots.find((l) => l.id === actionEl.dataset.lotId);
      if (lot) {
        uiState.calc.weightKg = Math.min(1000, lot.estimatedVolumeKg);
        uiState.calc.farmPricePerKg = lot.farmPricePerKg;
        uiState.calc.originProvinceId = lot.provinceId;
        uiState.calc.coldChainType = lot.coldChainType === 'frozen' ? 'frozen' : 'chilled';
        uiState.calc.tempC = uiState.calc.coldChainType === 'frozen' ? -18 : 3.5;
        uiState.activeTab = 'calculator';
        renderApp();
      }
    } else if (action === 'open-rfq') {
      openRfqModal(actionEl.dataset.lotId);
    } else if (action === 'contact-line') {
      const lot = state.lots.find((l) => l.id === actionEl.dataset.lotId);
      if (lot) openLineContactModal(lot);
    } else if (action === 'deal-contact-line') {
      const deal = state.deals.find((d) => d.id === actionEl.dataset.dealId);
      if (deal) {
        if (deal.status === 'Quoted' || deal.status === 'RFQ_Sent') {
          updateDealStatus(user, deal.id, 'Negotiating', { note: 'เปิดช่องทางเจรจา LINE / โทรศัพท์' });
        }
        openLineContactModal(deal);
        renderApp();
      }
    } else if (action === 'deal-step') {
      const res = updateDealStatus(user, actionEl.dataset.dealId, actionEl.dataset.next);
      showToast(res.ok ? `อัปเดตสถานะเป็น ${actionEl.dataset.next} แล้ว` : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (action === 'open-receive') {
      openReceiveModal(actionEl.dataset.dealId);
    } else if (action === 'open-review') {
      openReviewModal(actionEl.dataset.dealId);
    } else if (action === 'simulate-deal-gps') {
      handleSimulateDealGps(actionEl.dataset.dealId);
    } else if (action === 'open-audit') {
      const deal = state.deals.find((d) => d.id === actionEl.dataset.dealId);
      if (deal) {
        openModal(
          `Audit Trail — ${deal.id}`,
          deal.auditTrail
            .map((a) => `<div class="list-row"><div><span class="badge badge--ocean">${a.status}</span> <strong>${a.actor}</strong><div class="text-sm text-muted">${a.note}</div></div><span class="text-xs text-muted">${formatBangkokDateTime(a.at || a.created_at)}</span></div>`)
            .join('')
        );
      }
    } else if (action === 'request-pro') {
      const res = requestBuyerProUpgrade(user);
      showToast(res.ok ? 'แจ้งความประสงค์อัปเกรด Pro ถึง Admin แล้ว กรุณาติดต่อ LINE OA @shrimpmarket_oa เพื่อเปิดสิทธิ์' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (action === 'crew-respond') {
      const res = saveCrewBookingResponse(user, actionEl.dataset.bookingId, actionEl.dataset.decision);
      showToast(res.ok ? `อัปเดตงานจองเป็น ${actionEl.dataset.decision}` : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (action === 'open-weighing') {
      openModal(
        'บันทึกน้ำหนักชั่งจริงหน้าบ่อ',
        `<form id="crewWeighingForm" data-booking-id="${actionEl.dataset.bookingId}">
          <div class="form-group"><label class="form-label">น้ำหนักชั่งจริงรวม (กก.)</label><input id="weighActualKg" class="form-control" type="number" value="2850" required /></div>
          <div class="form-group"><label class="form-label">เช็กลิสต์คุณภาพ</label><input id="weighQualityNote" class="form-control" value="เปลือกแข็ง กุ้งสด สะอาด ผ่านเกณฑ์" required /></div>
          <button type="submit" class="btn btn--coral">บันทึกผลชั่งจริง</button>
        </form>`
      );
    } else if (action === 'admin-verify-farm') {
      const res = saveFarmApproval(user, actionEl.dataset.userId);
      showToast(res.ok ? 'อนุมัติป้าย ฟาร์ม Verified แล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (action === 'admin-set-tier') {
      const res = saveBuyerProTier(user, actionEl.dataset.userId, actionEl.dataset.tier);
      showToast(res.ok ? `อัปเดตสิทธิ์ผู้ซื้อเป็น ${actionEl.dataset.tier.toUpperCase()} แล้ว` : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (action === 'admin-save-ref') {
      const inp = document.querySelector(`.ref-price-input[data-ref-id="${actionEl.dataset.refId}"]`);
      if (inp) {
        const res = saveReferencePrice(user, actionEl.dataset.refId, inp.value);
        showToast(res.ok ? 'อัปเดตราคาตลาดอ้างอิงแล้ว' : res.error, res.ok ? 'success' : 'danger');
        renderApp();
      }
    } else if (action === 'export-buyer-csv' || action === 'export-admin-csv') {
      const rows = state.deals.map((d) => [d.id, getSpecies(d.speciesId).nameTh, d.sizeLabel, d.farmerName, d.buyerName, d.volumeKg, d.quotedPricePerKg, d.status, d.apdNumber || '-', d.is_sample ? 'SAMPLE' : 'REAL']);
      const csv = buildCsv(['Deal ID', 'ชนิดกุ้ง', 'ไซซ์', 'ฟาร์ม', 'ผู้ซื้อ', 'ปริมาณ (กก.)', 'ราคาเสนอ', 'สถานะ', 'APD', 'ประเภทข้อมูล'], rows);
      downloadCsvFile(`shrimpmarket_export_${Date.now()}.csv`, csv);
      showToast('ส่งออกไฟล์ Excel / CSV เรียบร้อยแล้ว', 'success');
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'regPassword') {
      const check = validateUserPassword(e.target.value);
      Object.entries(check.rules).forEach(([key, ok]) => {
        const el = document.querySelector(`#pwdRuleChecklist [data-rule="${key}"]`);
        if (el) el.classList.toggle('is-ok', ok);
      });
    }
    if (e.target.id === 'pubFilterSearch') {
      uiState.publicFilters.search = e.target.value;
      renderApp();
      const el = document.getElementById('pubFilterSearch');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
    if (e.target.id === 'filterSearch') {
      uiState.filters.search = e.target.value;
      renderApp();
      const el = document.getElementById('filterSearch');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
    if (e.target.id === 'crewFilterDistrict') {
      uiState.crewFilters.district = e.target.value;
      renderApp();
      const el = document.getElementById('crewFilterDistrict');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
    if (e.target.closest('#landedCostForm')) {
      syncCalculatorFromForm();
      renderApp();
    }
    if (e.target.closest('#orderNowSubmitForm')) {
      updateOrderNowCostPreview();
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.name === 'pubProvRadio') { uiState.publicFilters.provinceId = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterSpecies') { uiState.publicFilters.speciesId = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterSizeBand') { uiState.publicFilters.sizeBand = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterProvince') { uiState.publicFilters.provinceId = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterColdChain') { uiState.publicFilters.coldChainType = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterType') { uiState.publicFilters.listingType = e.target.value; renderApp(); }
    if (e.target.id === 'pubFilterVerified') { uiState.publicFilters.verifiedOnly = e.target.checked; renderApp(); }
    if (e.target.id === 'priceSpeciesSelect') { uiState.priceFilter.speciesId = e.target.value; renderApp(); }
    if (e.target.id === 'pricePeriodSelect') { uiState.priceFilter.period = e.target.value; renderApp(); }
    if (e.target.id === 'priceYearSelect') { uiState.priceFilter.year = e.target.value; renderApp(); }
    if (e.target.id === 'priceModeSelect') { uiState.priceFilter.mode = e.target.value; renderApp(); }
    if (e.target.id === 'filterSpecies') { uiState.filters.speciesId = e.target.value; renderApp(); }
    if (e.target.id === 'filterProvince') { uiState.filters.provinceId = e.target.value; renderApp(); }
    if (e.target.id === 'filterColdChain') { uiState.filters.coldChainType = e.target.value; renderApp(); }
    if (e.target.id === 'crewFilterTask') { uiState.crewFilters.task = e.target.value; renderApp(); }
    if (e.target.id === 'crewFilterProvince') { uiState.crewFilters.provinceId = e.target.value; renderApp(); }
    if (e.target.id === 'lineRegRole') {
      const box = document.getElementById('lineRegRoleExtra');
      if (box) box.innerHTML = renderLineRoleExtraFields(e.target.value);
    }
    if (e.target.id === 'reviewPhotoInput') {
      handleReviewPhotoSelected(e.target);
    }
    if (e.target.closest('#buyerPdpOrderForm')) {
      uiState.orderDraft = {
        volumeKg: document.getElementById('pdpOrderVol')?.value,
        destinationProvinceId: document.getElementById('pdpDestProv')?.value,
        coldChainType: document.getElementById('pdpColdChainType')?.value,
        transportMode: document.getElementById('pdpTransportMode')?.value,
        note: document.getElementById('pdpOrderNote')?.value,
      };
      renderApp();
    }
    if (e.target.closest('#landedCostForm')) {
      syncCalculatorFromForm();
      renderApp();
    }
    if (e.target.closest('#orderNowSubmitForm')) {
      updateOrderNowCostPreview();
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    const user = getCurrentSessionUser();

    if (form.id === 'chatbotForm') {
      e.preventDefault();
      const inp = document.getElementById('chatbotInput');
      const txt = inp ? inp.value.trim() : '';
      if (!txt) return;
      uiState.chat.messages.push({ sender: 'user', text: txt });
      uiState.chat.messages.push({ sender: 'bot', text: buildAssistantReply(txt) });
      renderApp();
      const box = document.getElementById('chatbotMessages');
      if (box) box.scrollTop = box.scrollHeight;
      const nextInp = document.getElementById('chatbotInput');
      if (nextInp) nextInp.focus();
    } else if (form.id === 'loginForm') {
      e.preventDefault();
      const res = loginWithCredentials({
        username: document.getElementById('loginUsername').value,
        password: document.getElementById('loginPassword').value,
      });
      if (res.ok) {
        closeModal();
        uiState.activeTab = null;
        showToast(`เข้าสู่ระบบสำเร็จ: ${res.user.name}`, 'success');
        renderApp();
        resumePendingLotAction(res.user);
      } else {
        showAuthError(res.error, res.lockedUntil || null);
      }
    } else if (form.id === 'adminLoginForm') {
      e.preventDefault();
      const email = document.getElementById('adminEmail').value;
      const res = loginWithCredentials({
        email,
        password: document.getElementById('adminPassword').value,
        adminOnly: true,
      });
      if (res.ok) {
        logAdminEventToSupabase(res.user.id, 'ADMIN_LOGIN_SUCCESS', 'users', `Admin login: ${email}`);
        closeModal();
        uiState.activeTab = null;
        showToast(`เข้าสู่ระบบ Admin Portal สำเร็จ: ${res.user.name}`, 'success');
        renderApp();
      } else {
        logAdminEventToSupabase(null, res.code || 'ADMIN_LOGIN_FAILED', 'users', `${email}: ${res.error}`);
        showAuthError(res.error, res.lockedUntil || null);
      }
    } else if (form.id === 'registerForm') {
      e.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      const res = registerUser({
        role: document.getElementById('regRole').value,
        contact: document.getElementById('regContact').value,
        name: document.getElementById('regName').value,
        provinceId: document.getElementById('regProvince').value,
        password: document.getElementById('regPassword').value,
      });
      if (res.ok) {
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'กำลังบันทึกข้อมูลลงฐานข้อมูล...';
        }
        (async () => {
          // รอให้บันทึกทั้งตาราง public.users (พร้อม province_id เป็น UUID) และ public.user_roles เสร็จสิ้นก่อนเปลี่ยนหน้า
          const dbRes = await persistUserAndRoleToSupabase(res.user);
          if (!dbRes.ok && !dbRes.skipped) {
            console.error('[registerForm] Supabase save failed:', dbRes);
            if (typeof window !== 'undefined' && typeof window.alert === 'function') {
              window.alert(`แจ้งเตือนการบันทึกข้อมูล (${dbRes.stage || 'database'}): ${dbRes.error}`);
            }
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = 'สมัครสมาชิกและเข้าสู่ระบบทันที';
            }
            return;
          }
          closeModal();
          uiState.activeTab = null;
          showToast(`สมัครสมาชิกและเข้าสู่ระบบสำเร็จ: ${res.user.name}`, 'success');
          renderApp();
          resumePendingLotAction(res.user);
        })();
      } else {
        showAuthError(res.error);
      }
    } else if (form.id === 'lineOnboardingForm') {
      e.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      const pending = uiState.pendingLineProfile || {};
      const payload = {
        userId: pending.userId || null,
        lineUserId: document.getElementById('lineRegLineUserId')?.value || pending.lineUserId || '',
        role: document.getElementById('lineRegRole')?.value || '',
        name: document.getElementById('lineRegName')?.value || '',
        phone: document.getElementById('lineRegPhone')?.value || '',
        email: document.getElementById('lineRegEmail')?.value || '',
        provinceId: document.getElementById('lineRegProvince')?.value || 'chachoengsao',
        district: document.getElementById('lineRegDistrict')?.value || '',
        companyName: document.getElementById('lineRegCompanyName')?.value || '',
        jorsorkor13: document.getElementById('lineRegJorsorkor13')?.value || '',
        sampleApdNo: document.getElementById('lineRegApdNo')?.value || '',
        crewName: document.getElementById('lineRegCrewName')?.value || '',
        headcount: document.getElementById('lineRegHeadcount')?.value || 6,
        transportName: document.getElementById('lineRegTransportName')?.value || '',
        coldChainType: document.getElementById('lineRegColdType')?.value || 'chilled',
      };
      const res = completeLineOnboardingRegistration(payload);
      if (res.ok) {
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'กำลังบันทึกข้อมูลและบทบาทลงฐานข้อมูล...';
        }
        (async () => {
          // await รอผลลัพธ์การบันทึกทั้ง public.users และ public.user_roles ให้เสร็จสิ้นก่อนเปลี่ยนหน้า
          let dbSync = await saveLineOnboardingToSupabase({ ...payload, userId: res.user.id });
          if (!dbSync.ok) {
            dbSync = await persistUserAndRoleToSupabase(res.user);
          }
          if (!dbSync.ok && !dbSync.skipped) {
            console.error('[lineOnboardingForm] Supabase save failed:', dbSync);
            if (typeof window !== 'undefined' && typeof window.alert === 'function') {
              window.alert(`ไม่สามารถบันทึกสิทธิ์ผู้ใช้งานลงฐานข้อมูลได้: ${dbSync.error || 'กรุณาลองใหม่อีกครั้ง'}`);
            }
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = 'ยืนยันลงทะเบียนและเข้าสู่ระบบ';
            }
            return;
          }
          uiState.pendingLineProfile = null;
          closeModal();
          uiState.activeTab = null;
          showToast(`ลงทะเบียนและเข้าสู่ระบบด้วย LINE สำเร็จ: ${res.user.name}`, 'success');
          renderApp();
          resumePendingLotAction(res.user);
        })();
      } else {
        const errBox = document.getElementById('lineOnboardingErrorBox');
        if (errBox) {
          errBox.textContent = res.error;
          errBox.hidden = false;
        } else {
          showToast(res.error, 'danger');
        }
      }
    } else if (form.id === 'workerApplicationForm') {
      e.preventDefault();
      const checkedSkills = Array.from(form.querySelectorAll('input[name="waSkills"]:checked')).map((el) => el.value);
      const rawDistricts = String(document.getElementById('waDistrict')?.value || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const rateType = document.getElementById('waRateType')?.value || 'pond_lump';
      const rateAmount = Number(document.getElementById('waRateAmount')?.value || 5000);
      const rateLabel =
        rateType === 'daily'
          ? `รายวัน ${rateAmount.toLocaleString()} บ./คน/วัน`
          : rateType === 'per_kg'
            ? `ตามน้ำหนัก ${rateAmount.toLocaleString()} บ./กก.`
            : `เหมาบ่อ ${rateAmount.toLocaleString()} บ./รอบ`;
      const provId = document.getElementById('waProvinceId')?.value || 'chachoengsao';
      const provObj = getState().provinces.find((p) => p.id === provId);
      const res = submitWorkerApplicationInDb({
        teamName: document.getElementById('waTeamName')?.value.trim(),
        leaderName: document.getElementById('waLeaderName')?.value.trim(),
        phone: document.getElementById('waPhone')?.value.trim(),
        headcount: Number(document.getElementById('waHeadcount')?.value || 5),
        provinceId: provId,
        province: provObj?.nameTh || '',
        district: rawDistricts[0] || '',
        districts: rawDistricts,
        skills: checkedSkills.length ? checkedSkills : ['จับกุ้ง', 'คัดไซซ์', 'แพ็กสินค้า'],
        rateType,
        rateAmount,
        rateLabel,
        equipment: document.getElementById('waEquipment')?.value.trim() || '',
      });
      if (res.ok) {
        closeModal();
        showToast(`บันทึกใบสมัครทีม "${res.crew.teamName}" ลงฐานข้อมูลเรียบร้อยแล้ว`, 'success');
        renderApp();
      } else {
        showToast(res.error || 'ส่งใบสมัครทีมคนงานไม่สำเร็จ', 'danger');
      }
    } else if (form.id === 'farmerProfileForm') {
      e.preventDefault();
      const provId = document.getElementById('profProvinceId')?.value || user?.provinceId || 'chachoengsao';
      const provObj = getState().provinces.find((p) => p.id === provId);
      const res = updateFarmProfileInDb(user, {
        farmName: document.getElementById('profFarmName')?.value.trim(),
        contactName: document.getElementById('profContactName')?.value.trim(),
        district: document.getElementById('profDistrict')?.value.trim(),
        provinceId: provId,
        province: provObj?.nameTh || '',
        monthlyCapacityKg: Number(document.getElementById('profMonthlyCapacity')?.value || 0),
        coldChainType: document.getElementById('profColdChainType')?.value || 'chilled',
        phone: document.getElementById('profPhone')?.value.trim(),
        lineId: document.getElementById('profLineId')?.value.trim(),
        jorsorkor13: document.getElementById('profJorsorkor13')?.value.trim(),
        sampleApdNo: document.getElementById('profSampleApdNo')?.value.trim(),
      });
      showToast(res.ok ? 'บันทึกโปรไฟล์ฟาร์มและซิงก์ข้อมูลความน่าเชื่อถือไปทุกล็อตแล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'buyerPdpOrderForm') {
      e.preventDefault();
      const res = createRFQ(user, {
        lotId: form.dataset.lotId,
        volumeKg: document.getElementById('pdpOrderVol').value,
        destinationProvinceId: document.getElementById('pdpDestProv').value,
        coldChainType: document.getElementById('pdpColdChainType')?.value || 'chilled',
        transportMode: document.getElementById('pdpTransportMode').value,
        note: document.getElementById('pdpOrderNote').value,
      });
      if (res.ok) {
        uiState.selectedLotId = null;
        uiState.orderDraft = {};
        uiState.activeTab = 'deals';
        renderApp();
        showToast(`ส่งคำสั่งซื้อ (${res.deal.id}) และยิงแจ้งเตือน LINE OA ทั้งสองฝั่ง + LINE Notify แล้ว`, 'success');
        triggerOrderLineAlertsAndPopup(res.deal, 'order');
      } else {
        showToast(res.error, 'danger');
      }
    } else if (form.id === 'orderNowSubmitForm') {
      e.preventDefault();
      const res = createRFQ(user, {
        lotId: form.dataset.lotId,
        volumeKg: document.getElementById('orderNowVolumeKg').value,
        destinationProvinceId: document.getElementById('orderNowDestProv').value,
        coldChainType: document.getElementById('orderNowColdChain')?.value || 'chilled',
        transportMode: document.getElementById('orderNowTransportMode').value,
        note: document.getElementById('orderNowNote')?.value || '',
      });
      if (res.ok) {
        uiState.activeTab = 'deals';
        renderApp();
        showToast(`ยืนยันคำสั่งซื้อ (${res.deal.id}) และแจ้งเตือน LINE OA ทั้งสองฝั่ง + LINE Notify แล้ว`, 'success');
        triggerOrderLineAlertsAndPopup(res.deal, 'order');
      } else {
        showToast(res.error, 'danger');
      }
    } else if (form.id === 'rfqSubmitForm') {
      e.preventDefault();
      const deliveryDate = document.getElementById('rfqDeliveryDate')?.value || '';
      const rawNote = document.getElementById('rfqNote')?.value?.trim() || '';
      const combinedNote = deliveryDate
        ? `วันรับสินค้าที่ต้องการ: ${deliveryDate}${rawNote ? ` | ${rawNote}` : ''}`
        : rawNote;
      const res = createRFQ(user, {
        lotId: form.dataset.lotId,
        volumeKg: document.getElementById('rfqVolumeKg').value,
        destinationProvinceId: document.getElementById('rfqDestProv').value,
        coldChainType: document.getElementById('rfqColdChainType')?.value || 'chilled',
        transportMode: document.getElementById('rfqTransportMode').value,
        neededDate: deliveryDate || undefined,
        note: combinedNote,
      });
      if (res.ok) {
        uiState.activeTab = 'deals';
        renderApp();
        showToast(`ส่งคำขอใบเสนอราคา (${res.deal.id}) สำเร็จแล้ว`, 'success');
        openOrderConfirmedModal(res.deal, 'rfq');
      } else {
        showToast(res.error, 'danger');
      }
    } else if (form.id === 'farmerCreateLotForm') {
      e.preventDefault();
      const res = createLot(user, {
        listingType: form.dataset.listingType,
        speciesId: document.getElementById('lotSpeciesId').value,
        pondName: document.getElementById('lotPondName').value,
        provinceId: document.getElementById('lotProvinceId').value,
        coldChainType: document.getElementById('lotColdChainType')?.value || 'chilled',
        sizeMinPcs: document.getElementById('lotSizeMin').value,
        sizeMaxPcs: document.getElementById('lotSizeMax').value,
        estimatedVolumeKg: document.getElementById('lotVolumeKg').value,
        farmPricePerKg: document.getElementById('lotPricePerKg').value,
        moqKg: document.getElementById('lotMoqKg').value,
        daysUntilHarvest: document.getElementById('lotDaysUntil').value,
        harvestDateStart: document.getElementById('lotHarvestDate').value,
      });
      showToast(res.ok ? `เผยแพร่ประกาศล็อต ${res.lot.id} เรียบร้อยแล้ว` : res.error, res.ok ? 'success' : 'danger');
      if (res.ok) uiState.activeTab = 'overview';
      renderApp();
    } else if (form.id === 'farmerApdForm') {
      e.preventDefault();
      const res = submitFarmApdVerification(user, {
        jorsorkor13: document.getElementById('apdJorsorkor').value,
        sampleApdNo: document.getElementById('apdSampleNo').value,
      });
      showToast(res.ok ? 'ส่งเอกสาร APD ให้ Admin ตรวจสอบแล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'farmerBookCrewForm') {
      e.preventDefault();
      const res = createWorkforceBooking(user, {
        lotId: document.getElementById('bookCrewLotId').value,
        crewId: document.getElementById('bookCrewId').value,
        harvestDate: document.getElementById('bookCrewDate').value,
      });
      showToast(res.ok ? `ส่งคำขอจองทีม (${res.booking.id}) แล้ว` : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'buyerDemandForm') {
      e.preventDefault();
      const res = createBuyerDemand(user, {
        speciesId: document.getElementById('demSpeciesId').value,
        volumeKg: document.getElementById('demVolumeKg').value,
        destinationProvinceId: document.getElementById('demDestProv').value,
        maxLandedPricePerKg: document.getElementById('demMaxPrice').value,
      });
      showToast(res.ok ? 'ลงประกาศความต้องการซื้อสำเร็จแล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'receiveDealForm') {
      e.preventDefault();
      const res = updateDealStatus(user, form.dataset.dealId, 'Completed', {
        actualReceivedKg: document.getElementById('recWeightKg').value,
        recordedTempC: document.getElementById('recTempC').value,
        apdNumber: document.getElementById('recApdNumber').value,
        note: 'ตรวจรับสินค้าปลายทางและบันทึกเลข APD เรียบร้อย',
      });
      if (res.ok) {
        closeModal();
        showToast(`ปิดดีลสำเร็จ (สูญเสียจริง ${res.deal.actualLossPct}%)`, 'success');
      } else showToast(res.error, 'danger');
      renderApp();
    } else if (form.id === 'dealReviewForm') {
      e.preventDefault();
      const res = saveDealReview(user, form.dataset.dealId, {
        farmScore: document.getElementById('revFarmScore').value,
        crewScore: document.getElementById('revCrewScore').value,
        transportScore: document.getElementById('revTransportScore').value,
        comment: document.getElementById('revComment').value,
        photoDataUrl: document.getElementById('revPhotoDataUrl')?.value || '',
        photoSizeMB: document.getElementById('revPhotoSizeMB')?.value || '',
      });
      if (res.ok) {
        closeModal();
        showToast('บันทึกคะแนนรีวิว 3 ฝ่ายและรูปภาพเรียบร้อยแล้ว', 'success');
      } else showToast(res.error, 'danger');
      renderApp();
    } else if (form.id === 'crewWeighingForm') {
      e.preventDefault();
      const res = saveHarvestWeighing(user, form.dataset.bookingId, {
        actualWeighedKg: document.getElementById('weighActualKg').value,
        qualityNote: document.getElementById('weighQualityNote').value,
      });
      if (res.ok) {
        closeModal();
        showToast(res.shortfallAlert || 'บันทึกน้ำหนักชั่งจริงแล้ว', res.shortfallAlert ? 'danger' : 'success');
      } else showToast(res.error, 'danger');
      renderApp();
    } else if (form.classList.contains('transport-quote-form')) {
      e.preventDefault();
      const res = saveTransportQuote(user, form.dataset.dealId, {
        quoteBaht: form.querySelector('.tq-baht').value,
        tempC: form.querySelector('.tq-temp').value,
      });
      showToast(res.ok ? 'บันทึกใบเสนอราคาขนส่งและอุณหภูมิแล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'adminAddProvinceForm') {
      e.preventDefault();
      const res = addProvince(user, {
        nameTh: document.getElementById('newProvName').value,
        region: document.getElementById('newProvRegion').value,
      });
      showToast(res.ok ? `เพิ่มจังหวัด ${res.province.nameTh} แล้ว` : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    } else if (form.id === 'superAdminSettingsForm') {
      e.preventDefault();
      const res = saveSystemSettings(user, {
        proMonthlyPrice: document.getElementById('setProPrice').value,
        proFirstMonthPromoPrice: document.getElementById('setProPromo').value,
        partnerTransportFeePerDeal: document.getElementById('setTransportFee').value,
        freeBuyerRfqQuotaPerMonth: document.getElementById('setFreeRfq').value,
        crewResponseTimeoutHours: document.getElementById('setCrewHours').value,
        freshnessMaxTransitHours: document.getElementById('setMaxHours').value,
      });
      showToast(res.ok ? 'บันทึกการตั้งค่าระบบและลง Admin Log แล้ว' : res.error, res.ok ? 'success' : 'danger');
      renderApp();
    }
  });
}

async function loadLiveMocPrices() {
  const res = await fetchLiveMocPricesFromSupabase();
  if (res && Array.isArray(res.rows) && res.rows.length > 0) {
    uiState.liveMocPrices = {
      ...uiState.liveMocPrices,
      priceDate: res.priceDate,
      updatedAt: res.updatedAt,
      source: res.source,
      isFallback: Boolean(res.isFallback),
      fromSupabase: Boolean(res.fromSupabase),
      rows: res.rows,
      historyRows: Array.isArray(res.historyRows) && res.historyRows.length ? res.historyRows : res.rows,
      loading: false,
    };
    renderApp();
  }
  return res;
}

async function handleRefreshMocPrices() {
  if (uiState.liveMocPrices.loading) return;
  uiState.liveMocPrices = { ...uiState.liveMocPrices, loading: true };
  renderApp();

  try {
    const res = await syncLiveMocPricesFromSource();
    if (res && Array.isArray(res.rows) && res.rows.length > 0) {
      uiState.liveMocPrices = {
        ...uiState.liveMocPrices,
        priceDate: res.priceDate || uiState.liveMocPrices.priceDate,
        updatedAt: res.updatedAt || new Date().toISOString(),
        source: res.source || 'mex.moc.go.th',
        isFallback: Boolean(res.isFallback),
        fromSupabase: Boolean(res.fromSupabase),
        rows: res.rows,
        historyRows: Array.isArray(res.historyRows) && res.historyRows.length ? res.historyRows : res.rows,
        loading: false,
      };
      if (res.ok && !res.fallbackUsed && res.source === 'mex.moc.go.th') {
        showToast(
          res.savedToSupabase
            ? 'อัปเดตราคากุ้งขาววันนี้จาก mex.moc.go.th และบันทึกลง Supabase แล้ว'
            : 'ดึงราคากุ้งขาววันนี้จาก mex.moc.go.th เรียบร้อยแล้ว',
          'success'
        );
      } else if (res.fromSupabase) {
        showToast('ดึงราคากุ้งขาวล่าสุดจากฐานข้อมูล Supabase เรียบร้อยแล้ว', 'info');
      } else {
        showToast('ไม่สามารถเชื่อมต่อ mex.moc.go.th ได้ในขณะนี้ แสดงราคาล่าสุดที่มีในระบบ', 'info');
      }
    } else {
      uiState.liveMocPrices = { ...uiState.liveMocPrices, loading: false };
      showToast('ไม่สามารถอัปเดตราคาได้ในขณะนี้', 'danger');
    }
  } catch {
    uiState.liveMocPrices = { ...uiState.liveMocPrices, loading: false };
    showToast('เกิดข้อผิดพลาดระหว่างอัปเดตราคา กรุณาลองใหม่', 'danger');
  }
  renderApp();
}

function startLineOAuthLogin() {
  const oauthState = generateLineOAuthState();
  saveLineOAuthState(oauthState);
  const authorizeUrl = buildLineLoginAuthorizeUrl(oauthState);
  if (typeof window !== 'undefined' && window.location) {
    window.location.assign(authorizeUrl);
  }
}

function renderLineRoleExtraFields(role) {
  if (role === 'farmer') {
    return `
      <div style="padding:12px; margin-bottom:12px; background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:12px;">
        <div style="font-size:0.8rem; font-weight:700; color:var(--ocean-dark, #0F4C81); margin-bottom:10px;">ข้อมูลเฉพาะเกษตรกร / ฟาร์มกุ้ง</div>
        <div class="form-group">
          <label class="form-label" for="lineRegDistrict">อำเภอที่ตั้งฟาร์ม</label>
          <input id="lineRegDistrict" class="form-control" placeholder="เช่น บางปะกง, พานทอง" />
        </div>
        <div class="grid-2">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegJorsorkor13">เลขทะเบียนเกษตรกร จสก. 13 หลัก (ไม่บังคับ)</label>
            <input id="lineRegJorsorkor13" class="form-control" maxlength="13" placeholder="เช่น 1240500123456" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegApdNo">เลขที่เอกสาร APD ตัวอย่าง (ไม่บังคับ)</label>
            <input id="lineRegApdNo" class="form-control" placeholder="เช่น APD-69-004812" />
          </div>
        </div>
      </div>
    `;
  }
  if (role === 'buyer') {
    return `
      <div style="padding:12px; margin-bottom:12px; background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:12px;">
        <div style="font-size:0.8rem; font-weight:700; color:var(--ocean-dark, #0F4C81); margin-bottom:10px;">ข้อมูลเฉพาะผู้ซื้อ / ร้านอาหาร / โรงแรม</div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="lineRegCompanyName">ชื่อร้านอาหาร / โรงแรม / บริษัท (ไม่บังคับ)</label>
          <input id="lineRegCompanyName" class="form-control" placeholder="เช่น ร้านอาหารทะเลสด หรือ บจก. ซีฟู้ด มาร์เก็ต" />
        </div>
      </div>
    `;
  }
  if (role === 'crew_leader') {
    return `
      <div style="padding:12px; margin-bottom:12px; background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:12px;">
        <div style="font-size:0.8rem; font-weight:700; color:var(--ocean-dark, #0F4C81); margin-bottom:10px;">ข้อมูลเฉพาะหัวหน้าทีมจับ-คัด-แพ็ก</div>
        <div class="grid-2">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegCrewName">ชื่อทีมคนงาน (ไม่บังคับ)</label>
            <input id="lineRegCrewName" class="form-control" placeholder="เช่น ทีมจับกุ้งบางปะกง โปร" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegHeadcount">จำนวนสมาชิกในทีม (คน)</label>
            <input id="lineRegHeadcount" class="form-control" type="number" min="1" max="50" value="6" />
          </div>
        </div>
      </div>
    `;
  }
  if (role === 'transport_provider') {
    return `
      <div style="padding:12px; margin-bottom:12px; background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:12px;">
        <div style="font-size:0.8rem; font-weight:700; color:var(--ocean-dark, #0F4C81); margin-bottom:10px;">ข้อมูลเฉพาะผู้ให้บริการขนส่งห้องเย็น</div>
        <div class="grid-2">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegTransportName">ชื่อบริษัท / รถห้องเย็น (ไม่บังคับ)</label>
            <input id="lineRegTransportName" class="form-control" placeholder="เช่น อีสเทิร์น โคลด์เชน เอ็กซ์เพรส" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="lineRegColdType">ประเภทห้องเย็นที่ให้บริการ</label>
            <select id="lineRegColdType" class="form-control">
              <option value="chilled">แช่เย็น (Chilled 2–8°C)</option>
              <option value="frozen">แช่แข็ง (Frozen -18°C)</option>
            </select>
          </div>
        </div>
      </div>
    `;
  }
  return '';
}

function openLineOnboardingModal(lineProfile = {}) {
  const state = getState();
  const safeName = String(lineProfile.displayName || '').replace(/"/g, '&quot;');
  const safePhone = String(lineProfile.phone || '').replace(/"/g, '&quot;');
  const safeEmail = String(lineProfile.email || '').replace(/"/g, '&quot;');
  const safeLineId = String(lineProfile.lineUserId || '').replace(/"/g, '&quot;');

  const html = `
    <div class="alert alert--info" style="margin-bottom:14px; display:flex; align-items:center; gap:8px;">
      ${icon('shield-check', 16)}
      <span>ยืนยันตัวตนผ่าน LINE เรียบร้อยแล้ว กรุณาเลือกบทบาทและกรอกข้อมูลเพิ่มเติมเพื่อเริ่มใช้งาน (ไม่ต้องตั้งรหัสผ่าน)</span>
    </div>

    <div id="lineOnboardingErrorBox" class="alert alert--danger" hidden></div>

    <form id="lineOnboardingForm">
      <input type="hidden" id="lineRegLineUserId" value="${safeLineId}" />

      <div class="form-group">
        <label class="form-label" for="lineRegRole">เลือกบทบาทการใช้งาน</label>
        <select id="lineRegRole" class="form-control" required>
          <option value="">-- กรุณาเลือกบทบาทการใช้งาน --</option>
          <option value="farmer">เกษตรกร / ฟาร์มกุ้ง (Farmer)</option>
          <option value="buyer">ผู้ซื้อ / ร้านอาหาร / โรงแรม / แพ (Buyer)</option>
          <option value="crew_leader">หัวหน้าทีมคนงานจับ-คัด-แพ็ก (Crew Leader)</option>
          <option value="transport_provider">ผู้ให้บริการขนส่งห้องเย็น (Transport Provider)</option>
        </select>
      </div>

      <div class="form-group">
        <label class="form-label" for="lineRegName">ชื่อ-นามสกุล หรือชื่อฟาร์ม/กิจการ</label>
        <input id="lineRegName" class="form-control" value="${safeName}" required placeholder="เช่น ฟาร์มกุ้งฉะเชิงเทรา หรือ คุณสมชาย" />
      </div>

      <div class="grid-2">
        <div class="form-group">
          <label class="form-label" for="lineRegPhone">เบอร์โทรศัพท์ติดต่อ</label>
          <input id="lineRegPhone" class="form-control" type="tel" value="${safePhone}" required placeholder="08x-xxx-xxxx" />
        </div>
        <div class="form-group">
          <label class="form-label" for="lineRegEmail">อีเมล (ไม่บังคับ)</label>
          <input id="lineRegEmail" class="form-control" type="email" value="${safeEmail}" placeholder="เว้นว่างได้หากไม่ระบุ" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="lineRegProvince">จังหวัด</label>
        ${renderProvinceCombobox({ id: 'lineRegProvince', provinces: state.provinces, selectedId: 'chachoengsao' })}
      </div>

      <div id="lineRegRoleExtra"></div>

      <button type="submit" class="btn btn--coral btn--block">
        ${icon('check-circle', 16)} <span>ยืนยันลงทะเบียนและเข้าสู่ระบบ</span>
      </button>
    </form>
  `;

  openModal('ลงทะเบียนข้อมูลเพิ่มเติมสำหรับผู้ใช้ LINE', html);
}

async function handleLineLoginCallbackIfPresent() {
  if (typeof window === 'undefined' || !window.location) return false;
  const params = new URLSearchParams(window.location.search || '');
  const isCallbackPath = window.location.pathname.endsWith('/callback');
  const hasLineParams = params.has('line_login') || (isCallbackPath && params.has('state'));
  if (!isCallbackPath && !hasLineParams) return false;

  const res = verifyAndCompleteLineLogin({
    returnedState: params.get('state'),
    lineLoginStatus: params.get('line_login'),
    onboardingRequired: params.get('onboarding_required') === '1',
    userId: params.get('user_id'),
    lineId: params.get('line_id'),
    displayName: params.get('display_name'),
    role: params.get('role'),
    phone: params.get('phone'),
    email: params.get('email'),
    error: params.get('error'),
  });

  // ล้างพารามิเตอร์ออกจาก URL หลังตรวจสอบ state เสร็จสิ้น
  try {
    window.history.replaceState({}, '', '/');
  } catch {}

  if (!res.ok) {
    renderApp();
    showToast(res.error, 'danger');
    if (res.code === 'STATE_MISMATCH') {
      openModal(
        'แจ้งเตือนความปลอดภัย (LINE Login)',
        `
          <div class="alert alert--danger" style="margin-bottom:14px;">
            ${icon('alert-triangle', 18)}
            <span>${res.error}</span>
          </div>
          <div class="action-row" style="justify-content:flex-end;">
            <button type="button" class="btn btn--outline" data-action="close-modal">ปิดหน้าต่าง</button>
            <button type="button" class="btn btn--line-oauth" data-action="line-oauth-login">${icon('line', 18)} <span>ลองเข้าสู่ระบบด้วย LINE อีกครั้ง</span></button>
          </div>
        `
      );
    }
    return true;
  }

  // ก่อนแสดงฟอร์มลงทะเบียน ให้ดึง LINE ID ไปตรวจสอบในตาราง users บน Supabase อีกครั้ง
  if (res.needsOnboarding) {
    const lineIdToCheck = res.lineProfile?.lineUserId || '';
    if (lineIdToCheck) {
      const dbLookup = await lookupLineUserInSupabaseClient(lineIdToCheck);
      if (dbLookup.found && dbLookup.role) {
        const autoLogin = loginExistingLineUser({
          userId: dbLookup.user?.id || res.lineProfile?.userId,
          lineUserId: lineIdToCheck,
          displayName: dbLookup.user?.display_name || res.lineProfile?.displayName,
          role: dbLookup.role,
          phone: dbLookup.user?.phone || res.lineProfile?.phone || '',
          email: dbLookup.user?.email || res.lineProfile?.email || '',
        });
        if (autoLogin.ok) {
          uiState.activeTab = null;
          renderApp();
          showToast(`เข้าสู่ระบบด้วย LINE สำเร็จ: ${autoLogin.user.name}`, 'success');
          return true;
        }
      }
    }

    await fetchProvincesFromSupabase();
    uiState.pendingLineProfile = res.lineProfile;
    renderApp();
    openLineOnboardingModal(res.lineProfile);
    return true;
  }

  uiState.activeTab = null;
  renderApp();
  showToast(`เข้าสู่ระบบด้วย LINE สำเร็จ: ${res.user.name}`, 'success');
  return true;
}

function triggerOrderLineAlertsAndPopup(deal, kind = 'order') {
  const state = getState();
  const originProv = state.provinces.find((p) => p.id === deal.originProvinceId) || state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === deal.destinationProvinceId) ||
    state.provinces.find((p) => p.id === 'bangkok') ||
    state.provinces[0];
  const lc = calculateLandedCost(
    {
      weightKg: deal.volumeKg,
      farmPricePerKg: deal.quotedPricePerKg,
      originProvinceId: deal.originProvinceId,
      destinationProvinceId: deal.destinationProvinceId,
      coldChainType: deal.coldChainType || 'chilled',
      transportMode: deal.transportMode || 'cold_truck',
    },
    state
  );
  const liveTemp = deal.coldChainType === 'frozen' ? -18.0 : 3.2;

  // ยิงแจ้งเตือน LINE OA ทั้งสองฝั่ง + LINE Notify ทันที
  dispatchOrderConfirmationAlerts({
    deal,
    originProv,
    destProv,
    landedCost: lc,
    tempC: liveTemp,
  });

  // แสดงป๊อปอัปยืนยันคำสั่งซื้อพร้อมสถานะ LINE OA / LINE Notify และพิกัด-อุณหภูมิ
  const text = buildLineContactMessage(state, deal);
  const latStr = Number(originProv.lat || 13.6904).toFixed(4);
  const lngStr = Number(originProv.lng || 101.0779).toFixed(4);
  openModal(
    kind === 'rfq' ? 'ส่งคำขอใบเสนอราคา (RFQ) สำเร็จแล้ว' : 'ยืนยันคำสั่งซื้อและส่งแจ้งเตือน LINE OA สำเร็จ',
    `
      <div class="alert alert--success" style="margin-bottom:12px; display:flex; align-items:flex-start; gap:8px;">
        ${icon('check-circle', 18)}
        <div>
          <strong>ยืนยันคำสั่งซื้อ ${deal.id} เรียบร้อยแล้ว</strong>
          <div class="text-xs" style="margin-top:3px;">
            ระบบยิงแจ้งเตือนเข้า <strong>LINE OA ฝั่งเกษตรกร</strong>, <strong>LINE OA ฝั่งผู้ซื้อ</strong> และ <strong>LINE Notify ติดตามอุณหภูมิตู้แช่</strong> แล้ว
          </div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:12px; margin-bottom:12px; background:var(--bg-page, #F8FAFC); border:1px solid var(--border-subtle); border-radius:12px; font-size:0.84rem;">
        <div>ยอด Landed Cost ถึงปลายทาง:<br/><strong class="text-ocean">${Math.round(lc.totalCostLow).toLocaleString()} – ${Math.round(lc.totalCostHigh).toLocaleString()} บาท</strong></div>
        <div>อุณหภูมิตู้แช่ปัจจุบัน:<br/><strong class="text-success">${liveTemp.toFixed(1)}°C (${deal.coldChainType === 'frozen' ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C'})</strong></div>
        <div style="grid-column:1 / -1;">ตำแหน่งปัจจุบัน: <strong>${originProv.nameTh} (${latStr}, ${lngStr}) → ปลายทาง ${destProv.nameTh}</strong></div>
      </div>
      <div class="form-group">
        <label class="form-label">ข้อความสรุปสำหรับส่งต่อใน LINE OA</label>
        <textarea id="lineCopyTextarea" class="form-control" rows="5" readonly>${text}</textarea>
      </div>
      <div class="action-row" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn--line" id="copyLineMsgBtn">${icon('message-square', 16)} <span>คัดลอกข้อความส่ง LINE</span></button>
          <a class="btn btn--primary" href="tel:${deal.farmerPhone || '0814567890'}">${icon('phone', 16)} <span>โทร ${deal.farmerPhone || '081-456-7890'}</span></a>
        </div>
        <button type="button" class="btn btn--outline" data-action="close-modal">ปิดหน้าต่าง</button>
      </div>
    `
  );
}

async function handleSimulateDealGps(dealId) {
  const state = getState();
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return;

  const isFrozen = deal.coldChainType === 'frozen';
  const currentPct = Number.isFinite(Number(deal.gpsProgressPct)) ? Number(deal.gpsProgressPct) : 20;
  const nextPct = currentPct >= 100 ? 20 : Math.min(100, currentPct + 20);
  const simTemp = isFrozen
    ? Number((-18.4 + Math.random() * 0.8).toFixed(1))
    : Number((2.6 + Math.random() * 1.4).toFixed(1));

  deal.gpsProgressPct = nextPct;
  deal.recordedTempC = simTemp;
  saveState(state);

  const originProv = state.provinces.find((p) => p.id === deal.originProvinceId) || state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === deal.destinationProvinceId) ||
    state.provinces.find((p) => p.id === 'bangkok') ||
    state.provinces[0];
  const frac = nextPct / 100;
  const lat = Number((originProv.lat + (destProv.lat - originProv.lat) * frac).toFixed(4));
  const lng = Number((originProv.lng + (destProv.lng - originProv.lng) * frac).toFixed(4));
  const stageLabel =
    nextPct < 40
      ? 'ออกจากหน้าฟาร์มต้นทาง'
      : nextPct < 80
      ? 'กำลังขนส่งบนเส้นทางหลัก'
      : nextPct < 100
      ? 'ใกล้ถึงจุดส่งมอบผู้ซื้อ'
      : 'ถึงจุดหมายปลายทางแล้ว';

  await dispatchColdChainTrackingNotify({
    deal,
    originName: originProv.nameTh,
    destName: destProv.nameTh,
    lat,
    lng,
    tempC: simTemp,
    progressPct: nextPct,
    stageLabel,
  });

  renderApp();
  showToast(
    `อัปเดตตำแหน่งรถ ${nextPct}% (${lat}, ${lng}) • อุณหภูมิ ${simTemp}°C พร้อมส่งแจ้งเตือน LINE Notify แล้ว`,
    'success'
  );
}

async function handleReviewPhotoSelected(inputEl) {
  const file = inputEl?.files?.[0];
  const statusEl = document.getElementById('reviewPhotoStatus');
  const previewEl = document.getElementById('reviewPhotoPreview');
  const dataEl = document.getElementById('revPhotoDataUrl');
  const sizeEl = document.getElementById('revPhotoSizeMB');
  if (!file) return;

  if (statusEl) statusEl.textContent = 'กำลังบีบอัดรูปภาพด้วย HTML5 Canvas และ FileReader...';
  try {
    const res = await compressImageFile(file, { minTargetMB: 3, maxTargetMB: 5 });
    if (dataEl) dataEl.value = res.dataUrl;
    if (sizeEl) sizeEl.value = res.compressedSizeMB;
    if (previewEl) {
      previewEl.src = res.dataUrl;
      previewEl.hidden = false;
    }
    if (statusEl) {
      statusEl.textContent = res.wasCompressed
        ? `บีบอัดสำเร็จด้วย HTML5 Canvas: ${res.originalSizeMB} → ${res.compressedSizeMB} (เป้าหมาย 3–5 MB)`
        : `พร้อมอัปโหลด: ขนาด ${res.compressedSizeMB} (ไม่เกินเกณฑ์ 5 MB)`;
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = String(err?.message || 'ไม่สามารถอ่านหรือบีบอัดรูปภาพได้');
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    bindProvinceComboboxEvents();
    renderApp();
    handleLineLoginCallbackIfPresent();
    // รองรับการเปิดหน้า Admin Login โดยตรงผ่าน URL #/admin-login หรือ /admin-login
    if (
      !getCurrentSessionUser() &&
      (window.location.hash === '#/admin-login' || window.location.pathname.endsWith('/admin-login'))
    ) {
      openAdminLoginModal();
    }
    window.addEventListener('hashchange', () => {
      if (!getCurrentSessionUser() && window.location.hash === '#/admin-login') {
        openAdminLoginModal();
      }
    });
    syncFromSupabase().then((res) => {
      if (res.ok && res.updated) renderApp();
    });
    loadLiveMocPrices();
    subscribeToRealtimeChanges((table) => {
      if (table === 'moc_shrimp_prices') {
        loadLiveMocPrices();
        showToast('อัปเดตราคากุ้งขาวแวนนาไมล่าสุดจาก Supabase แบบ Real-time', 'info');
        return;
      }
      renderApp();
      showToast(`อัปเดตข้อมูลแบบ Real-time จากระบบกลาง (${table})`, 'info');
    });
  });
}
