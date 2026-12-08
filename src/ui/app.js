/**
 * ShrimpMarket — ตัวควบคุมหลักของแอปพลิเคชัน (Application Controller)
 * - Public Marketplace First: หน้าตลาดกลางซื้อขายกุ้งสด + ข้อมูลความน่าเชื่อถือฟาร์ม + กราฟ/ตารางราคากลางกระทรวงพาณิชย์ + สมัครงานทีมจับ-คัด-แพ็ก
 * - แยกช่องทางเข้าสู่ระบบผู้ใช้ทั่วไป (รหัสผ่าน >= 6 ตัวอักษร + Quick Login 4 บทบาท) กับ Admin Portal (/admin-login บังคับ Email+Password 8-10 ตัวอักษร ล็อก 5 นาทีเมื่อผิด 3 ครั้ง)
 * - รองรับระบบขนส่งห้องเย็น 2 แบบ (แช่เย็น 2–8°C และแช่แข็ง -18°C), แก้ไขโปรไฟล์ฟาร์มจริง, ค้นหาคนงานแยกทักษะ/อำเภอ/จังหวัด และสมัครงานทีมคนงานบันทึกลง DB ทันที
 * - ไม่มีระบบตัดบัตร/ชำระเงินออนไลน์ในเว็บ (ใช้ LINE OA / โทรศัพท์ และแจ้งอัปเกรดนอกระบบ)
 * - ใช้ Vector SVG Icons เท่านั้น (ห้ามใช้ Emoji เด็ดขาด)
 */

import { getState, buildCsv } from '../core/store.js';
import {
  getCurrentSessionUser,
  validateUserPassword,
  loginWithCredentials,
  quickDemoLogin,
  logout,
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
} from '../services/db.js';
import { icon } from './icons.js';
import { HERO_MOTION_SLIDES, renderLandingPage } from './views_landing.js';
import { getMenusForUser, renderPortalContent } from './views_portal.js';
import { buildAssistantReply, renderChatbotWidget } from './chatbot.js';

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
  priceFilter: { speciesId: 'whiteleg', period: 'yearly', year: 'all', mode: 'wholesale' },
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
          เข้าสู่ระบบด่วนสำหรับทดสอบ (Quick Test Login — 4 บทบาทหน้าบ้าน)
        </div>
        <div class="demo-grid">
          <button type="button" class="demo-btn" data-demo-login="u_farmer_01">Farmer (เกษตรกร)<span>ฟาร์มบางปะกง</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_buyer_free">Buyer (ผู้ซื้อ)<span>ร้านอาหารริมทะเล</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_crew_01">Crew Leader (ทีมคนงาน)<span>ทีมจับกุ้งบางปะกง</span></button>
          <button type="button" class="demo-btn" data-demo-login="u_transport_01">Transport (ขนส่งห้องเย็น)<span>อีสเทิร์น โคลด์เชน</span></button>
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
        <div class="form-group"><label class="form-label" for="regProvince">จังหวัด</label><select id="regProvince" class="form-control">${provOpts}</select></div>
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
          <select id="waProvinceId" class="form-control">${provOpts}</select>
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

function openRfqModal(lotId) {
  const state = getState();
  const user = getCurrentSessionUser();
  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot || !user) return;
  const sp = getSpecies(lot.speciesId);
  const avail = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
  const provOpts = state.provinces.map((p) => `<option value="${p.id}" ${p.id === user.provinceId ? 'selected' : ''}>${p.nameTh}</option>`).join('');
  const defaultCold = lot.coldChainType === 'frozen' ? 'frozen' : 'chilled';

  openModal(
    `ขอใบเสนอราคา (RFQ) — ${lot.farmerName}`,
    `
      <p class="text-sm text-muted" style="margin:0 0 12px;">
        <strong>${sp.nameTh}</strong> (${lot.sizeLabel}) • ราคาหน้าฟาร์ม <strong>${lot.farmPricePerKg} บ./กก.</strong> • คงเหลือ <strong>${avail.toLocaleString()} กก.</strong>
      </p>
      <form id="rfqSubmitForm" data-lot-id="${lot.id}">
        <div class="form-group"><label class="form-label">ปริมาณที่ขอราคา (กก. — ขั้นต่ำ ${lot.moqKg} กก.)</label><input id="rfqVolumeKg" class="form-control" type="number" min="${lot.moqKg}" max="${avail}" value="${Math.min(avail, Math.max(lot.moqKg, 500))}" required /></div>
        <div class="form-group"><label class="form-label">จังหวัดปลายทาง</label><select id="rfqDestProv" class="form-control">${provOpts}</select></div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="rfqColdChainType">ประเภทห้องเย็น</label>
            <select id="rfqColdChainType" class="form-control">
              <option value="chilled" ${defaultCold === 'chilled' ? 'selected' : ''}>แช่เย็น (2–8°C)</option>
              <option value="frozen" ${defaultCold === 'frozen' ? 'selected' : ''}>แช่แข็ง (-18°C ส่งระยะไกล)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">วิธีขนส่งที่ต้องการคำนวณแนบ RFQ</label><select id="rfqTransportMode" class="form-control"><option value="cold_truck">รถห้องเย็นเหมา/รวมเที่ยว</option><option value="chilled_parcel">พัสดุแช่เย็นตามน้ำหนัก</option><option value="farm_own">รถฟาร์มส่งเอง</option></select></div>
        </div>
        <div class="form-group"><label class="form-label">หมายเหตุถึงฟาร์ม</label><input id="rfqNote" class="form-control" placeholder="เช่น ต้องการรับช่วงเช้า 06:00 น." /></div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--coral">ส่งคำขอใบเสนอราคา (RFQ)</button>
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
    `ให้คะแนนรีวิวแยก 3 ฝ่าย (${dealId})`,
    `
      <form id="dealReviewForm" data-deal-id="${dealId}">
        <div class="grid-3">
          <div class="form-group"><label class="form-label">คะแนนฟาร์ม (1–5)</label><input id="revFarmScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
          <div class="form-group"><label class="form-label">คะแนนทีมคนงาน (1–5)</label><input id="revCrewScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
          <div class="form-group"><label class="form-label">คะแนนผู้ขนส่ง (1–5)</label><input id="revTransportScore" class="form-control" type="number" min="1" max="5" value="5" required /></div>
        </div>
        <div class="form-group"><label class="form-label">ความเห็นเพิ่มเติม</label><textarea id="revComment" class="form-control" rows="3"></textarea></div>
        <div class="action-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn--outline" data-action="close-modal">ยกเลิก</button>
          <button type="submit" class="btn btn--primary">ส่งคะแนนรีวิว 3 ฝ่าย</button>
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

function bindEvents() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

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

    const demoBtn = e.target.closest('[data-demo-login]');
    if (demoBtn) {
      const res = quickDemoLogin(demoBtn.dataset.demoLogin);
      if (res.ok) {
        closeModal();
        uiState.activeTab = null;
        showToast(`เข้าสู่ระบบสำเร็จ: ${res.user.name}`, 'success');
        renderApp();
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
      openAuthModal(actionEl.dataset.authTab || 'login');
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
    } else if (action === 'open-audit') {
      const deal = state.deals.find((d) => d.id === actionEl.dataset.dealId);
      if (deal) {
        openModal(
          `Audit Trail — ${deal.id}`,
          deal.auditTrail
            .map((a) => `<div class="list-row"><div><span class="badge badge--ocean">${a.status}</span> <strong>${a.actor}</strong><div class="text-sm text-muted">${a.note}</div></div><span class="text-xs text-muted">${a.at.slice(0, 16).replace('T', ' ')}</span></div>`)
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
      const res = registerUser({
        role: document.getElementById('regRole').value,
        contact: document.getElementById('regContact').value,
        name: document.getElementById('regName').value,
        provinceId: document.getElementById('regProvince').value,
        password: document.getElementById('regPassword').value,
      });
      if (res.ok) {
        closeModal();
        uiState.activeTab = null;
        showToast(`สมัครสมาชิกและเข้าสู่ระบบสำเร็จ: ${res.user.name}`, 'success');
        renderApp();
      } else {
        showAuthError(res.error);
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
        showToast(`ส่งคำสั่งซื้อ (${res.deal.id}) หักสต็อกจองและแจ้งเตือนฟาร์มเรียบร้อยแล้ว`, 'success');
      } else {
        showToast(res.error, 'danger');
      }
      renderApp();
    } else if (form.id === 'rfqSubmitForm') {
      e.preventDefault();
      const res = createRFQ(user, {
        lotId: form.dataset.lotId,
        volumeKg: document.getElementById('rfqVolumeKg').value,
        destinationProvinceId: document.getElementById('rfqDestProv').value,
        coldChainType: document.getElementById('rfqColdChainType')?.value || 'chilled',
        transportMode: document.getElementById('rfqTransportMode').value,
        note: document.getElementById('rfqNote').value,
      });
      if (res.ok) {
        closeModal();
        uiState.activeTab = 'deals';
        showToast(`ส่งคำขอใบเสนอราคา (${res.deal.id}) สำเร็จแล้ว`, 'success');
      } else showToast(res.error, 'danger');
      renderApp();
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
      });
      if (res.ok) {
        closeModal();
        showToast('บันทึกคะแนนรีวิว 3 ฝ่ายเรียบร้อยแล้ว', 'success');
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

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderApp();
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
    subscribeToRealtimeChanges((table) => {
      renderApp();
      showToast(`อัปเดตข้อมูลแบบ Real-time จากระบบกลาง (${table})`, 'info');
    });
  });
}
