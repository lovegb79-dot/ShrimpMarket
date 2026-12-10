/**
 * ShrimpMarket — Strict Role-Based Portal Views (ZERO Emojis, Vector Icons ONLY)
 * Each role sees ONLY its own assigned sidebar/bottom-nav items and tools.
 * - No online card payment / checkout in web (uses LINE OA / Phone & off-platform upgrade)
 * - Full Farm Trust metadata on all cards (district, province, completedDealsCount, ratingAvg, monthlyCapacityKg, coldChainType)
 * - Farmer Profile editing (updateFarmProfileInDb), 2 Cold-Chain types (chilled 2-8°C / frozen -18°C), Crew search (task/province/district)
 * - Buyer MOC Reference Prices chart & table (mex.moc.go.th retail & wholesale)
 */

import { icon } from './icons.js';
import { SHRIMP_SPECIES, DEAL_STATUS_LABELS } from '../data/seed.js';
import {
  getSpecies,
  getProvinceName,
  getReferencePriceForLot,
  isLotVisibleToUser,
  computeKpiDashboard,
  searchCrews,
} from '../core/workflow.js';
import { calculateLandedCost } from '../core/landedCost.js';
import { renderCalculatorView } from './views_calculator.js';
import { renderMocPricesSection } from './views_landing.js';
import { renderProvinceCombobox } from './provinceCombobox.js';
import { formatBangkokDateTime } from '../core/datetime.js';

export const ROLE_MENUS = {
  farmer: [
    { id: 'order_alerts', label: 'แจ้งเตือนคำสั่งซื้อใหม่', icon: 'bell' },
    { id: 'overview', label: 'ภาพรวมฟาร์ม', icon: 'layout' },
    { id: 'farm_profile', label: 'โปรไฟล์ฟาร์ม & APD', icon: 'store' },
    { id: 'pre_harvest', label: 'จัดการบ่อ & รอบจับล่วงหน้า', icon: 'calendar' },
    { id: 'ready_stock', label: 'ประกาศกุ้งพร้อมส่ง', icon: 'package' },
    { id: 'rfq_allocation', label: 'จัดสรรออเดอร์ & ตอบรับคำสั่งซื้อ', icon: 'file-text' },
    { id: 'workforce', label: 'ค้นหา & จองทีมคนงาน', icon: 'users' },
    { id: 'logistics', label: 'เรียกรถขนส่งห้องเย็น', icon: 'truck' },
    { id: 'apd_verify', label: 'ยืนยันตัวตนฟาร์ม (APD)', icon: 'shield-check' },
  ],
  buyer: [
    { id: 'marketplace', label: 'เลือกซื้อล็อตกุ้ง', icon: 'layers' },
    { id: 'moc_prices', label: 'ราคากลาง ก.พาณิชย์', icon: 'trending-up' },
    { id: 'calculator', label: 'คำนวณต้นทุนถึงมือ', icon: 'calculator' },
    { id: 'deals', label: 'คำสั่งซื้อ & ติดตามสถานะ', icon: 'file-text' },
    { id: 'receiving', label: 'ตรวจรับสินค้า & รีวิว', icon: 'check-circle' },
    { id: 'demands', label: 'ประกาศความต้องการซื้อ', icon: 'clipboard-check' },
    { id: 'pro_upgrade', label: 'อัปเกรดสมาชิก Pro', icon: 'award' },
  ],
  crew_leader: [
    { id: 'job_requests', label: 'งานที่ถูกจองเข้ามา', icon: 'clipboard-check' },
    { id: 'schedule', label: 'ปฏิทินและพื้นที่รับงาน', icon: 'calendar' },
    { id: 'harvest_log', label: 'บันทึกผลชั่งหน้าบ่อ', icon: 'package' },
    { id: 'crew_reviews', label: 'คะแนนรีวิวทีม', icon: 'star' },
  ],
  transport_provider: [
    { id: 'quote_requests', label: 'งานขอราคาขนส่ง', icon: 'file-text' },
    { id: 'active_deliveries', label: 'ตารางงานจัดส่งของฉัน', icon: 'truck' },
    { id: 'transit_temp', label: 'สถานะ & อุณหภูมิห้องเย็น', icon: 'thermometer' },
    { id: 'fleet_settings', label: 'ตั้งค่ารถและเรทราคา', icon: 'settings' },
  ],
  admin: [
    { id: 'kpi_dashboard', label: 'แดชบอร์ด KPI & รายได้', icon: 'bar-chart' },
    { id: 'verify_queue', label: 'อนุมัติป้าย Verified', icon: 'shield-check' },
    { id: 'network_db', label: 'ฐานข้อมูลคนงาน & ขนส่ง', icon: 'users' },
    { id: 'pro_manage', label: 'เปิดสิทธิ์ Buyer Pro', icon: 'award' },
    { id: 'system_settings', label: 'ตั้งค่าราคา & ระบบ', icon: 'settings' },
    { id: 'security_logs', label: 'บันทึกความปลอดภัย', icon: 'lock' },
  ],
  super_admin: [
    { id: 'kpi_dashboard', label: 'แดชบอร์ด KPI & รายได้', icon: 'bar-chart' },
    { id: 'verify_queue', label: 'อนุมัติป้าย Verified', icon: 'shield-check' },
    { id: 'network_db', label: 'ฐานข้อมูลคนงาน & ขนส่ง', icon: 'users' },
    { id: 'pro_manage', label: 'เปิดสิทธิ์ Buyer Pro', icon: 'award' },
    { id: 'system_settings', label: 'ตั้งค่าราคา & ระบบ', icon: 'settings' },
    { id: 'security_logs', label: 'บันทึกความปลอดภัย', icon: 'lock' },
  ],
};

export function getMenusForUser(user) {
  return ROLE_MENUS[user?.role] || [];
}

const STEP_FLOW = [
  'RFQ_Sent',
  'Quoted',
  'Negotiating',
  'Confirmed',
  'Harvest_In_Progress',
  'Packing_Ready',
  'In_Transit',
  'Delivered',
  'Completed',
];

function getColdChainBadge(coldChainType) {
  const isFrozen = coldChainType === 'frozen';
  return `<span class="badge ${isFrozen ? 'badge--ocean' : 'badge--green'}">${icon('thermometer', 12)} ${isFrozen ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C'}</span>`;
}

function renderDealCard(state, deal, user) {
  const sp = getSpecies(deal.speciesId);
  const currentIdx = STEP_FLOW.indexOf(deal.status);
  const stepper = STEP_FLOW.map((st, idx) => {
    const cls = deal.status === 'Cancelled' ? '' : idx < currentIdx ? 'is-done' : idx === currentIdx ? 'is-current' : '';
    return `<span class="step-chip ${cls}">${DEAL_STATUS_LABELS[st]}</span>`;
  }).join('');

  const showPhones = ['Confirmed', 'Harvest_In_Progress', 'Packing_Ready', 'In_Transit', 'Delivered', 'Completed'].includes(deal.status);
  const actions = [];

  if (user.role === 'farmer') {
    if (deal.status === 'RFQ_Sent') {
      actions.push(`<button type="button" class="btn btn--primary btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Quoted">เสนอราคาตอบกลับ</button>`);
    }
    if (deal.status === 'Quoted' || deal.status === 'Negotiating') {
      actions.push(`<button type="button" class="btn btn--coral btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Confirmed">ยืนยันดีล &amp; กันสต็อก</button>`);
    }
    if (['RFQ_Sent', 'Quoted', 'Negotiating', 'Confirmed'].includes(deal.status)) {
      actions.push(`<button type="button" class="btn btn--danger btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Cancelled">ยกเลิกดีล (คืนสต็อก)</button>`);
    }
  }

  if (user.role === 'buyer' && (deal.status === 'Quoted' || deal.status === 'RFQ_Sent')) {
    actions.push(`<button type="button" class="btn btn--line btn--sm" data-action="deal-contact-line" data-deal-id="${deal.id}">${icon('message-square', 15)} <span>ติดต่อ LINE / โทร</span></button>`);
  }

  if ((user.role === 'crew_leader' || user.role === 'farmer') && deal.status === 'Confirmed') {
    actions.push(`<button type="button" class="btn btn--primary btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Harvest_In_Progress">เริ่มจับ &amp; ชั่งจริง</button>`);
  }
  if ((user.role === 'crew_leader' || user.role === 'farmer') && deal.status === 'Harvest_In_Progress') {
    actions.push(`<button type="button" class="btn btn--primary btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Packing_Ready">แพ็กน้ำแข็งเสร็จ</button>`);
  }
  if (user.role === 'transport_provider' && deal.status === 'Packing_Ready') {
    actions.push(`<button type="button" class="btn btn--primary btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="In_Transit">เริ่มขนส่งห้องเย็น</button>`);
  }
  if (user.role === 'transport_provider' && deal.status === 'In_Transit') {
    actions.push(`<button type="button" class="btn btn--coral btn--sm" data-action="deal-step" data-deal-id="${deal.id}" data-next="Delivered">ถึงปลายทางแล้ว</button>`);
  }
  if (user.role === 'buyer' && deal.status === 'Delivered') {
    actions.push(`<button type="button" class="btn btn--coral btn--sm" data-action="open-receive" data-deal-id="${deal.id}">ตรวจรับ &amp; บันทึก APD</button>`);
  }
  if (user.role === 'buyer' && deal.status === 'Completed' && !deal.reviewed) {
    actions.push(`<button type="button" class="btn btn--primary btn--sm" data-action="open-review" data-deal-id="${deal.id}">${icon('star', 15)} <span>ให้คะแนนรีวิว 3 ฝ่าย</span></button>`);
  }

  actions.push(`<button type="button" class="btn btn--outline btn--sm" data-action="open-audit" data-deal-id="${deal.id}">Audit Trail (${deal.auditTrail.length})</button>`);

  const isFrozenDeal = deal.coldChainType === 'frozen';
  const tempAlert =
    deal.recordedTempC !== null &&
    deal.recordedTempC !== undefined &&
    (isFrozenDeal
      ? Number(deal.recordedTempC) > -18
      : Number(deal.recordedTempC) < state.systemSettings.freshnessTempMinC || Number(deal.recordedTempC) > state.systemSettings.freshnessTempMaxC);

  // คำนวณ Progress Bar (0-100%) และพิกัดรถขนส่งจำลองบนแผนที่ Google Maps จริง
  const baseProgress =
    deal.status === 'Cancelled'
      ? 0
      : deal.status === 'Completed'
      ? 100
      : Math.max(10, Math.round(((Math.max(0, currentIdx) + 1) / STEP_FLOW.length) * 100));
  const progressPct = Number.isFinite(Number(deal.gpsProgressPct))
    ? Math.min(100, Math.max(0, Number(deal.gpsProgressPct)))
    : baseProgress;

  const originProv = state.provinces.find((p) => p.id === deal.originProvinceId) || state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === deal.destinationProvinceId) ||
    state.provinces.find((p) => p.id === 'bangkok') ||
    state.provinces[0];
  const frac = progressPct / 100;
  const simLat = Number(originProv.lat + (destProv.lat - originProv.lat) * frac).toFixed(4);
  const simLng = Number(originProv.lng + (destProv.lng - originProv.lng) * frac).toFixed(4);
  const liveTemp =
    deal.recordedTempC !== null && deal.recordedTempC !== undefined
      ? Number(deal.recordedTempC)
      : isFrozenDeal
      ? -18.0
      : 3.2;
  const gmapsEmbedUrl = `https://maps.google.com/maps?q=${simLat},${simLng}&z=9&output=embed`;
  const gmapsRouteUrl = `https://www.google.com/maps/dir/${originProv.lat},${originProv.lng}/${destProv.lat},${destProv.lng}`;

  actions.push(
    `<button type="button" class="btn btn--outline-ocean btn--sm" data-action="simulate-deal-gps" data-deal-id="${deal.id}">${icon('truck', 14)} <span>จำลองขยับตำแหน่งรถ &amp; แจ้ง LINE Notify</span></button>`
  );

  return `
    <article class="surface-card deal-card">
      <div class="deal-card__head">
        <div>
          <strong class="deal-card__title">${deal.id} — ${sp.nameTh} (${deal.sizeLabel})</strong>
          <div class="text-muted text-sm">
            ฟาร์ม: <strong>${deal.farmerName}</strong> (${originProv.nameTh}) ถึง ผู้ซื้อ: <strong>${deal.buyerName}</strong> (${destProv.nameTh})
            ${deal.buyerTier === 'pro' ? '<span class="badge badge--coral">ผู้ซื้อ Pro</span>' : ''}
            ${getColdChainBadge(deal.coldChainType)}
          </div>
        </div>
        <span class="badge ${deal.status === 'Completed' ? 'badge--green' : deal.status === 'Cancelled' ? 'badge--danger' : 'badge--ocean'}">
          ${DEAL_STATUS_LABELS[deal.status] || deal.status}
        </span>
      </div>

      <!-- Progress Bar ติดตามสถานะการจัดส่ง -->
      <div class="deal-progress-box">
        <div class="deal-progress-head">
          <span class="text-xs" style="font-weight:700; color:var(--ink-secondary);">ความคืบหน้าการขนส่ง (${originProv.nameTh} → ${destProv.nameTh})</span>
          <strong class="text-xs text-ocean">${progressPct}%</strong>
        </div>
        <div class="deal-progress-track" role="progressbar" aria-valuenow="${progressPct}" aria-valuemin="0" aria-valuemax="100">
          <div class="deal-progress-fill" style="width:${progressPct}%;"></div>
        </div>
      </div>

      <div class="deal-meta-row">
        <span>ปริมาณ: <strong>${Number(deal.volumeKg || 0).toLocaleString()} กก.</strong></span>
        <span>ราคาเสนอ: <strong>${Number(deal.quotedPricePerKg || 0).toLocaleString()} บ./กก.</strong></span>
        <span>ต้นทุนถึงมือประมาณ: <strong>${deal.estimatedLandedLow}–${deal.estimatedLandedHigh} บ./กก.</strong></span>
        <span>ขนส่ง: <strong>${deal.transporterName} (${Number(deal.transportQuoteBaht || 0).toLocaleString()} บ.)</strong></span>
        <span>อุณหภูมิตู้แช่: <strong class="${tempAlert ? 'text-danger' : 'text-success'}">${liveTemp.toFixed(1)}°C</strong></span>
        <span>พิกัดรถจำลอง: <strong>${simLat}, ${simLng}</strong></span>
        ${deal.actualLossPct !== null ? `<span>สูญเสียจริง: <strong>${deal.actualLossPct}%</strong></span>` : ''}
        ${deal.apdNumber ? `<span>เลข APD: <strong>${deal.apdNumber}</strong></span>` : ''}
      </div>

      <!-- แผนที่จริง Google Maps จำลองตำแหน่งรถจากหน้าฟาร์มไปยังผู้ซื้อ -->
      ${
        deal.status !== 'Cancelled'
          ? `<div class="deal-gmap-box">
              <div class="deal-gmap-head">
                <span class="text-xs" style="display:inline-flex; align-items:center; gap:5px; font-weight:700; color:var(--ocean-dark);">
                  ${icon('map-pin', 13)} <span>แผนที่จริง Google Maps — จำลองตำแหน่งรถขนส่ง (${simLat}, ${simLng}) • อุณหภูมิ ${liveTemp.toFixed(1)}°C</span>
                </span>
                <a href="${gmapsRouteUrl}" target="_blank" rel="noopener noreferrer" class="text-xs" style="font-weight:700; color:var(--ocean-primary); text-decoration:none;">
                  เปิดเส้นทางบน Google Maps
                </a>
              </div>
              <iframe
                title="แผนที่ติดตามรถขนส่ง ${deal.id}"
                src="${gmapsEmbedUrl}"
                class="deal-gmap-frame"
                loading="lazy"
                referrerpolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>`
          : ''
      }

      ${
        showPhones
          ? `<div class="contact-reveal">${icon('phone', 15)} <span>เบอร์ติดต่อหลังยืนยันดีล (BR-15): ฟาร์ม ${deal.farmerPhone} (LINE: ${deal.farmerLine}) • ผู้ซื้อ ${deal.buyerPhone}</span></div>`
          : ''
      }
      <div class="status-pills-row">${stepper}</div>
      <div class="action-row">${actions.join('')}</div>
    </article>
  `;
}

export function renderPortalContent(state, user, activeTab, uiContext) {
  const menus = getMenusForUser(user);
  const validTab = menus.some((m) => m.id === activeTab) ? activeTab : menus[0]?.id;

  if (user.role === 'farmer') return renderFarmerTab(state, user, validTab, uiContext);
  if (user.role === 'buyer') return renderBuyerTab(state, user, validTab, uiContext);
  if (user.role === 'crew_leader') return renderCrewTab(state, user, validTab);
  if (user.role === 'transport_provider') return renderTransportTab(state, user, validTab);
  return renderAdminTab(state, user, validTab);
}

/* ========================= FARMER PORTAL ========================= */
function renderFarmerTab(state, user, tab, uiContext = {}) {
  const myLots = state.lots.filter((l) => l.farmerId === user.id);
  const myDeals = state.deals.filter((d) => d.farmerId === user.id);
  const speciesOpts = SHRIMP_SPECIES.map((s) => `<option value="${s.id}">${s.nameTh}</option>`).join('');
  const provOpts = state.provinces.map((p) => `<option value="${p.id}" ${p.id === user.provinceId ? 'selected' : ''}>${p.nameTh}</option>`).join('');
  const provName = user.province || getProvinceName(state, user.provinceId);

  if (tab === 'order_alerts') {
    const myNotis = (state.notifications || []).filter((n) => n.targetUserId === user.id || n.role === 'farmer');
    const incomingDeals = myDeals.filter((d) => ['RFQ_Sent', 'Quoted', 'Negotiating'].includes(d.status));
    const unreadCount = myNotis.filter((n) => !n.read).length;
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">การแจ้งเตือนคำสั่งซื้อใหม่ (${unreadCount} ยังไม่อ่าน)</h1>
          <p class="page-sub">แจ้งเตือนแบบ Real-time ทันทีที่มีผู้ซื้อส่งคำสั่งซื้อเข้ามาในล็อตกุ้งของฟาร์ม</p>
        </div>
        ${unreadCount > 0 ? `<button type="button" class="btn btn--outline btn--sm" data-action="mark-notis-read">${icon('check', 14)} <span>ทำเครื่องหมายว่าอ่านแล้ว</span></button>` : ''}
      </div>

      <div class="surface-card" style="margin-bottom:18px;">
        <h2 class="card-title">ประวัติการแจ้งเตือนล่าสุด</h2>
        ${
          myNotis.length
            ? myNotis
                .map(
                  (n) => `
              <div class="list-row" style="${!n.read ? 'background:var(--ocean-soft); padding:10px 12px; border-radius:var(--radius-sm); margin-bottom:6px;' : ''}">
                <div>
                  <div style="font-weight:700; color:var(--ink-primary); display:flex; align-items:center; gap:6px;">
                    ${icon('bell', 14)} <span>${n.title || 'แจ้งเตือนคำสั่งซื้อ'}</span>
                    ${!n.read ? '<span class="badge badge--coral">ใหม่</span>' : ''}
                  </div>
                  <div class="text-sm text-muted" style="margin-top:3px;">${n.message}</div>
                </div>
                <span class="text-xs text-muted">${formatBangkokDateTime(n.at || n.created_at)}</span>
              </div>`
                )
                .join('')
            : '<p class="text-muted text-sm">ยังไม่มีการแจ้งเตือนคำสั่งซื้อใหม่</p>'
        }
      </div>

      <div class="surface-card">
        <h2 class="card-title">คำสั่งซื้อที่รอการยืนยันจากฟาร์ม (${incomingDeals.length} รายการ)</h2>
        ${incomingDeals.length ? incomingDeals.map((d) => renderDealCard(state, d, user)).join('') : '<p class="text-muted text-sm">ไม่มีคำสั่งซื้อค้างรอการยืนยัน</p>'}
      </div>
    `;
  }

  if (tab === 'overview') {
    const totalVol = myLots.reduce((s, l) => s + l.estimatedVolumeKg, 0);
    const totalRes = myLots.reduce((s, l) => s + l.reservedKg, 0);
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ภาพรวมฟาร์ม — ${user.name}</h1>
          <p class="page-sub">
            ${icon('map-pin', 14)} อ.${user.district || '-'} จ.${provName} •
            กำลังการผลิต <strong>${Number(user.monthlyCapacityKg || 0).toLocaleString()} กก./เดือน</strong> •
            ปิดแล้ว <strong>${Number(user.completedDealsCount || 0)} ดีล</strong> •
            รีวิว <strong>${Number(user.ratingAvg || 4.8).toFixed(1)}/5</strong>
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn--outline btn--sm" data-portal-tab="farm_profile">${icon('settings', 14)} <span>แก้ไขโปรไฟล์ฟาร์ม</span></button>
          <span class="badge ${user.verified ? 'badge--green' : 'badge--warning'}">
            ${icon('shield-check', 14)} <span>${user.verified ? 'ฟาร์ม Verified (APD)' : 'รอตรวจ Verified'}</span>
          </span>
        </div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-card__label">ล็อตกุ้งที่เปิดขาย</div><div class="kpi-card__value">${myLots.length} ล็อต</div></div>
        <div class="kpi-card"><div class="kpi-card__label">ปริมาณคาดการณ์รวม</div><div class="kpi-card__value">${totalVol.toLocaleString()} กก.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">ยอดจองแล้ว (Reserved)</div><div class="kpi-card__value">${totalRes.toLocaleString()} กก.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">ดีลสำเร็จ / กำลังผลิตต่อเดือน</div><div class="kpi-card__value">${Number(user.completedDealsCount || 0)} ดีล</div></div>
      </div>
      <div class="surface-card">
        <h2 class="card-title">ล็อตกุ้งของฟาร์ม</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>บ่อ / ประเภท</th><th>ชนิด / ไซซ์</th><th>ขนส่งห้องเย็น</th><th>ราคาหน้าฟาร์ม</th><th>คงเหลือ / ทั้งหมด</th><th>วันจับ</th></tr></thead>
            <tbody>
              ${myLots
                .map(
                  (l) => `
                  <tr>
                    <td><strong>${l.pondName}</strong><br/><span class="text-muted text-xs">${l.listingType === 'pre_harvest' ? 'แผนจับล่วงหน้า' : 'พร้อมส่ง'}</span></td>
                    <td>${getSpecies(l.speciesId).nameTh} (${l.sizeLabel})</td>
                    <td>${getColdChainBadge(l.coldChainType)}</td>
                    <td><strong>${l.farmPricePerKg} บ./กก.</strong></td>
                    <td>${(l.estimatedVolumeKg - l.reservedKg).toLocaleString()} / ${l.estimatedVolumeKg.toLocaleString()} กก.</td>
                    <td>${l.harvestDateStart}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'farm_profile') {
    const currentColdChain = user.coldChainType === 'frozen' ? 'frozen' : 'chilled';
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">โปรไฟล์ฟาร์มและข้อมูลความน่าเชื่อถือ (Farm Profile &amp; APD)</h1>
          <p class="page-sub">ข้อมูลชื่อฟาร์ม อำเภอ-จังหวัด กำลังการผลิตต่อเดือน และรูปแบบขนส่งจะซิงก์ไปยังการ์ดสินค้าทุกใบของฟาร์มทันที</p>
        </div>
        <span class="badge ${user.verified ? 'badge--green' : 'badge--warning'}">
          ${icon('shield-check', 14)} <span>${user.verified ? 'ฟาร์ม Verified (APD)' : 'รอตรวจ Verified'}</span>
        </span>
      </div>

      <div class="kpi-grid" style="margin-bottom:18px;">
        <div class="kpi-card"><div class="kpi-card__label">พื้นที่ฟาร์มปัจจุบัน</div><div class="kpi-card__value" style="font-size:1.1rem;">อ.${user.district || '-'} จ.${provName}</div></div>
        <div class="kpi-card"><div class="kpi-card__label">กำลังการผลิตต่อเดือน</div><div class="kpi-card__value">${Number(user.monthlyCapacityKg || 0).toLocaleString()} กก.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">ดีลที่ปิดสำเร็จ</div><div class="kpi-card__value">${Number(user.completedDealsCount || 0)} ดีล</div></div>
        <div class="kpi-card"><div class="kpi-card__label">คะแนนรีวิวเฉลี่ย</div><div class="kpi-card__value">${Number(user.ratingAvg || 4.8).toFixed(1)} / 5</div></div>
      </div>

      <form id="farmerProfileForm" class="surface-card">
        <h2 class="card-title">แก้ไขข้อมูลฟาร์มและเอกสาร APD</h2>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="profFarmName">ชื่อฟาร์ม / กิจการ</label>
            <input id="profFarmName" class="form-control" value="${user.name || ''}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="profContactName">ชื่อผู้ดูแล / เจ้าของฟาร์ม</label>
            <input id="profContactName" class="form-control" value="${user.contactName || ''}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="profDistrict">อำเภอ (District)</label>
            <input id="profDistrict" class="form-control" value="${user.district || ''}" placeholder="เช่น บางปะกง, พานทอง, เมืองสมุทรสาคร" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="profProvinceId">จังหวัด (Province)</label>
            ${renderProvinceCombobox({ id: 'profProvinceId', provinces: state.provinces, selectedId: user.provinceId || 'chachoengsao' })}
          </div>
          <div class="form-group">
            <label class="form-label" for="profMonthlyCapacity">กำลังการผลิตต่อเดือน (กก./เดือน)</label>
            <input id="profMonthlyCapacity" class="form-control" type="number" min="100" step="100" value="${Number(user.monthlyCapacityKg || 5000)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="profColdChainType">ประเภทขนส่งห้องเย็นหลักของฟาร์ม</label>
            <select id="profColdChainType" class="form-control">
              <option value="chilled" ${currentColdChain === 'chilled' ? 'selected' : ''}>แช่เย็น (Chilled 2–8°C — สดใหม่พร้อมขาย)</option>
              <option value="frozen" ${currentColdChain === 'frozen' ? 'selected' : ''}>แช่แข็ง (Frozen -18°C — สำหรับส่งระยะไกล)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="profPhone">เบอร์โทรศัพท์ติดต่อ</label>
            <input id="profPhone" class="form-control" value="${user.phone || ''}" placeholder="08x-xxx-xxxx" />
          </div>
          <div class="form-group">
            <label class="form-label" for="profLineId">LINE OA / LINE ID ฟาร์ม</label>
            <input id="profLineId" class="form-control" value="${user.lineId || ''}" placeholder="@farm_line" />
          </div>
          <div class="form-group">
            <label class="form-label" for="profJorsorkor13">เลขทะเบียนเกษตรกร จสค. 13 หลัก (เก็บเป็นความลับ BR-14)</label>
            <input id="profJorsorkor13" class="form-control" maxlength="13" value="${user.apdSubmission?.jorsorkor13 || ''}" placeholder="1240500123456" />
          </div>
          <div class="form-group">
            <label class="form-label" for="profSampleApdNo">เลขที่เอกสาร APD ตัวอย่าง</label>
            <input id="profSampleApdNo" class="form-control" value="${user.apdSubmission?.sampleApdNo || ''}" placeholder="APD-69-004812" />
          </div>
        </div>
        <button type="submit" class="btn btn--coral">${icon('check-circle', 16)} <span>บันทึกโปรไฟล์ฟาร์มและซิงก์ทุกล็อต</span></button>
      </form>
    `;
  }

  if (tab === 'pre_harvest' || tab === 'ready_stock') {
    const isPre = tab === 'pre_harvest';
    const defaultColdChain = user.coldChainType === 'frozen' ? 'frozen' : 'chilled';
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">${isPre ? 'แผนรอบจับล่วงหน้า (Pre-harvest Listing)' : 'ประกาศกุ้งพร้อมส่ง (Ready Stock)'}</h1>
          <p class="page-sub">${isPre ? 'ลงประกาศล่วงหน้าได้สูงสุด 30 วันก่อนวันจับ เลือกประเภทขนส่งแช่เย็น 2–8°C หรือแช่แข็ง -18°C ได้' : 'สำหรับกุ้งที่จับขึ้นบ่อแล้ว เลือกประเภทขนส่งแช่เย็น 2–8°C หรือแช่แข็ง -18°C พร้อมจัดสรรทันที'}</p>
        </div>
      </div>
      <form id="farmerCreateLotForm" class="surface-card" data-listing-type="${tab}">
        <div class="grid-2">
          <div class="form-group"><label class="form-label">ชนิดกุ้ง</label><select id="lotSpeciesId" class="form-control">${speciesOpts}</select></div>
          <div class="form-group"><label class="form-label">ชื่อบ่อ / ล็อต</label><input id="lotPondName" class="form-control" value="${isPre ? 'บ่อ 6 (แผนจับรอบเช้า)' : 'ล็อตพร้อมส่ง เช้านี้'}" required /></div>
          <div class="form-group"><label class="form-label">จังหวัดฟาร์ม</label>${renderProvinceCombobox({ id: 'lotProvinceId', provinces: state.provinces, selectedId: user.provinceId || 'chachoengsao' })}</div>
          <div class="form-group">
            <label class="form-label" for="lotColdChainType">ประเภทขนส่งห้องเย็น (2 แบบ)</label>
            <select id="lotColdChainType" class="form-control">
              <option value="chilled" ${defaultColdChain === 'chilled' ? 'selected' : ''}>แช่เย็น (Chilled 2–8°C — มีเตือนความสดเมื่อเกิน 6 ชม.)</option>
              <option value="frozen" ${defaultColdChain === 'frozen' ? 'selected' : ''}>แช่แข็ง (Frozen -18°C — สำหรับส่งระยะไกลทั่วประเทศ)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">ราคาหน้าฟาร์ม (บาท/กก.)</label><input id="lotPricePerKg" class="form-control" type="number" value="152" required /></div>
          <div class="form-group"><label class="form-label">ขั้นต่ำ MOQ (กก.)</label><input id="lotMoqKg" class="form-control" type="number" value="200" required /></div>
          <div class="form-group"><label class="form-label">ไซซ์ต่ำสุด (ตัว/กก.)</label><input id="lotSizeMin" class="form-control" type="number" value="45" required /></div>
          <div class="form-group"><label class="form-label">ไซซ์สูงสุด (ตัว/กก.)</label><input id="lotSizeMax" class="form-control" type="number" value="55" required /></div>
          <div class="form-group"><label class="form-label">ปริมาณ (กก.)</label><input id="lotVolumeKg" class="form-control" type="number" value="2000" required /></div>
          ${isPre ? '<div class="form-group"><label class="form-label">ล่วงหน้ากี่วันก่อนจับ (1–30 วัน)</label><input id="lotDaysUntil" class="form-control" type="number" min="1" max="30" value="12" required /></div>' : '<input id="lotDaysUntil" type="hidden" value="0" />'}
          <div class="form-group"><label class="form-label">วันที่จับ</label><input id="lotHarvestDate" class="form-control" type="date" value="2026-12-20" required /></div>
        </div>
        <button type="submit" class="btn btn--coral">${icon('plus', 16)} <span>เผยแพร่ประกาศ${isPre ? 'แผนจับล่วงหน้า' : 'กุ้งพร้อมส่ง'}</span></button>
      </form>
    `;
  }

  if (tab === 'rfq_allocation') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">คำขอใบเสนอราคา (RFQ) และการจัดสรรล็อต</h1>
          <p class="page-sub">ฟาร์มเป็นผู้ตัดสินใจยืนยันการจัดสรร ระบบกันยอดจองเกินอัตโนมัติ (BR-03 / BR-06)</p>
        </div>
      </div>
      ${myDeals.map((d) => renderDealCard(state, d, user)).join('') || '<div class="surface-card">ยังไม่มีคำขอใบเสนอราคาเข้ามา</div>'}
    `;
  }

  if (tab === 'workforce') {
    const cf = uiContext.crewFilters || { task: 'all', provinceId: 'all', district: '' };
    const matchedCrews = searchCrews(state, {
      task: cf.task === 'all' ? '' : cf.task,
      provinceId: cf.provinceId === 'all' ? '' : cf.provinceId,
      district: cf.district || '',
    });
    const selectedCrewId = uiContext.selectedBookingCrewId || matchedCrews[0]?.id || state.crews[0]?.id || '';
    const crewOpts = state.crews
      .map((c) => `<option value="${c.id}" ${c.id === selectedCrewId ? 'selected' : ''}>${c.teamName} (${c.district || '-'}, ${c.province || getProvinceName(state, c.provinceId)}) — ${c.rateLabel}</option>`)
      .join('');
    const lotOpts = myLots.map((l) => `<option value="${l.id}">${l.pondName} (${getSpecies(l.speciesId).nameTh} • ${l.estimatedVolumeKg} กก.)</option>`).join('');

    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ค้นหาและจองทีมคนงาน (จับกุ้ง / คัดไซซ์ / แพ็กสินค้า)</h1>
          <p class="page-sub">กรองแยกตามประเภทงาน จังหวัด และอำเภอ • กันจองซ้อนวันอัตโนมัติ หัวหน้าทีมตอบรับภายใน ${state.systemSettings.crewResponseTimeoutHours} ชม. (BR-09)</p>
        </div>
        <button type="button" class="btn btn--outline btn--sm" data-action="open-worker-apply">
          ${icon('user-plus', 15)} <span>สมัครงานทีมจับ-คัด-แพ็ก</span>
        </button>
      </div>

      <div class="surface-card" style="margin-bottom:18px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
          <h2 class="card-title" style="margin:0;">ค้นหาทีมคนงานตามประเภทงานและพื้นที่ (${matchedCrews.length} ทีม)</h2>
          <button type="button" class="btn btn--outline btn--sm" data-action="reset-crew-filters">ล้างตัวกรองคนงาน</button>
        </div>
        <div class="grid-3" style="margin-bottom:14px;">
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="crewFilterTask">ประเภทงาน (ทักษะ)</label>
            <select id="crewFilterTask" class="form-control">
              <option value="all" ${(cf.task || 'all') === 'all' ? 'selected' : ''}>ทุกประเภทงาน (จับ / คัด / แพ็ก)</option>
              <option value="catching" ${cf.task === 'catching' ? 'selected' : ''}>จับกุ้ง (Catching)</option>
              <option value="sorting" ${cf.task === 'sorting' ? 'selected' : ''}>คัดไซซ์ (Sorting)</option>
              <option value="packing" ${cf.task === 'packing' ? 'selected' : ''}>แพ็กสินค้า (Packing)</option>
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="crewFilterProvince">จังหวัดที่รับงาน</label>
            ${renderProvinceCombobox({ id: 'crewFilterProvince', provinces: state.provinces, selectedId: cf.provinceId || 'all', includeAll: true, allLabel: 'ทุกจังหวัด' })}
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="crewFilterDistrict">ค้นหาอำเภอ</label>
            <input id="crewFilterDistrict" class="form-control" value="${cf.district || ''}" placeholder="เช่น บางปะกง, พนัสนิคม" />
          </div>
        </div>

        <div class="grid-2">
          ${
            matchedCrews.length
              ? matchedCrews
                  .map(
                    (c) => `
                <div class="surface-card" style="border:1px solid ${c.id === selectedCrewId ? 'var(--ocean-primary)' : 'var(--border-subtle)'}; margin:0;">
                  <div class="deal-card__head">
                    <strong>${c.teamName}</strong>
                    <span class="badge badge--green">${icon('star', 12)} ${Number(c.ratingAvg || 4.8).toFixed(1)}/5</span>
                  </div>
                  <div class="text-xs text-muted" style="margin:4px 0 8px;">
                    ${icon('map-pin', 12)} อ.${c.district || (c.districts && c.districts[0]) || '-'} จ.${c.province || getProvinceName(state, c.provinceId)} •
                    หัวหน้าทีม: ${c.leaderName} • ${c.headcount} คน
                  </div>
                  <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                    ${(c.skills || []).map((sk) => `<span class="badge badge--ocean">${sk}</span>`).join('')}
                  </div>
                  <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                    <span class="text-sm"><strong>${c.rateLabel}</strong></span>
                    <button type="button" class="btn btn--primary btn--sm" data-action="select-crew-for-booking" data-crew-id="${c.id}">เลือกจองทีมนี้</button>
                  </div>
                </div>`
                  )
                  .join('')
              : '<p class="text-muted text-sm" style="margin:0;">ไม่พบทีมคนงานที่ตรงกับเงื่อนไขที่ค้นหา</p>'
          }
        </div>
      </div>

      <div class="grid-2">
        <form id="farmerBookCrewForm" class="surface-card">
          <h2 class="card-title">ส่งคำขอจองทีมคนงานเข้าแผนจับ</h2>
          <div class="form-group"><label class="form-label">เลือกล็อตรอบจับ</label><select id="bookCrewLotId" class="form-control">${lotOpts}</select></div>
          <div class="form-group"><label class="form-label">เลือกทีมคนงานในเครือข่าย</label><select id="bookCrewId" class="form-control">${crewOpts}</select></div>
          <div class="form-group"><label class="form-label">วันที่ต้องการจับ</label><input id="bookCrewDate" class="form-control" type="date" value="2026-12-20" required /></div>
          <button type="submit" class="btn btn--coral">ส่งคำขอจองทีมคนงาน</button>
        </form>
        <div class="surface-card">
          <h2 class="card-title">รายการจองทีมของฟาร์ม</h2>
          ${state.crewBookings
            .map(
              (b) => `
              <div class="list-row">
                <div><strong>${b.crewName}</strong><div class="text-muted text-xs">วันที่ ${b.harvestDate} • ล็อต ${b.lotId} • ${b.rateAmount.toLocaleString()} บ.</div></div>
                <span class="badge ${b.status === 'Accepted' || b.status === 'Completed' ? 'badge--green' : 'badge--warning'}">${b.status}</span>
              </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  if (tab === 'logistics') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">เลือกผู้ให้บริการขนส่งห้องเย็น (Logistics)</h1>
          <p class="page-sub">เปรียบเทียบรถฟาร์มส่งเอง รถห้องเย็นพันธมิตร (แช่เย็น 2–8°C / แช่แข็ง -18°C) และพัสดุแช่เย็น</p>
        </div>
      </div>
      <div class="grid-2">
        ${state.transporters
          .map(
            (t) => `
            <div class="surface-card">
              <div class="deal-card__head">
                <strong>${t.companyName}</strong>
                <span class="badge badge--green">${icon('shield-check', 13)} Verified</span>
              </div>
              <p class="text-muted text-sm">${t.vehicleType}</p>
              <div class="text-sm">เส้นทาง: ${t.routes.join(', ')} • อัตราอ้างอิง: <strong>${t.baseRatePerTrip.toLocaleString()} บาท/เที่ยว</strong></div>
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  // apd_verify
  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">ยืนยันตัวตนฟาร์มด้วยเลข จสค. 13 หลัก และ APD</h1>
        <p class="page-sub">เอกสารเก็บเป็นความลับเพื่อตรวจสอบโดย Admin เท่านั้น ไม่เปิดเผยต่อสาธารณะ (BR-14)</p>
      </div>
    </div>
    <form id="farmerApdForm" class="surface-card" style="max-width:640px;">
      <div class="form-group"><label class="form-label">เลข จสค. 13 หลัก</label><input id="apdJorsorkor" class="form-control" maxlength="13" value="${user.apdSubmission?.jorsorkor13 || ''}" placeholder="1240500123456" required /></div>
      <div class="form-group"><label class="form-label">เลขที่เอกสาร APD จากการขายครั้งก่อนอย่างน้อย 1 ฉบับ</label><input id="apdSampleNo" class="form-control" value="${user.apdSubmission?.sampleApdNo || ''}" placeholder="APD-69-004812" required /></div>
      <button type="submit" class="btn btn--primary">${icon('shield-check', 16)} <span>ส่งเอกสารขอรับป้าย ฟาร์ม Verified</span></button>
    </form>
  `;
}

/* ========================= BUYER PORTAL ========================= */
function renderBuyerTab(state, user, tab, uiContext) {
  const isPro = user.tier === 'pro';
  const myDeals = state.deals.filter((d) => d.buyerId === user.id);

  if (tab === 'moc_prices') {
    return renderMocPricesSection(uiContext.priceFilter, uiContext.liveMocPrices);
  }

  if (tab === 'marketplace') {
    if (uiContext.selectedLotId) {
      const lot = state.lots.find((l) => l.id === uiContext.selectedLotId);
      if (lot) {
        const sp = getSpecies(lot.speciesId);
        const provName = lot.province || getProvinceName(state, lot.provinceId);
        const districtText = lot.district ? `อ.${lot.district} จ.${provName}` : `จ.${provName}`;
        const avail = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
        const draft = uiContext.orderDraft || {};
        const volKg = Number(draft.volumeKg || Math.min(avail || lot.moqKg, Math.max(lot.moqKg, 300)));
        const destProvId = draft.destinationProvinceId || user.provinceId || 'bangkok';
        const transportMode = draft.transportMode || 'cold_truck';
        const coldChainType = draft.coldChainType || lot.coldChainType || 'chilled';
        const tempC = coldChainType === 'frozen' ? -18 : 3.5;

        const lc = calculateLandedCost(
          {
            weightKg: volKg,
            farmPricePerKg: lot.farmPricePerKg,
            originProvinceId: lot.provinceId,
            destinationProvinceId: destProvId,
            transportMode,
            coldChainType,
            tempC,
          },
          state
        );

        const breakdownRows = lc.breakdown
          .map((row) => {
            const valText = row.low === row.high ? `${row.low.toLocaleString()} บ.` : `${row.low.toLocaleString()}–${row.high.toLocaleString()} บ.`;
            return `<div class="list-row" style="padding:7px 0;"><div><strong style="font-size:0.84rem;">${row.label}</strong><div class="text-xs text-muted">${row.note}</div></div><strong style="white-space:nowrap; font-size:0.85rem;">${valText}</strong></div>`;
          })
          .join('');

        return `
          <div style="margin-bottom:14px;">
            <button type="button" class="btn btn--outline btn--sm" data-action="close-buyer-lot">
              ${icon('chevron-left', 15)} <span>กลับไปหน้ารวมล็อตกุ้ง</span>
            </button>
          </div>

          <div class="ecom-pdp-grid">
            <div class="surface-card">
              <div class="ecom-product-card__media" style="border-radius:var(--radius-md); overflow:hidden; margin-bottom:16px;">
                <img src="${lot.shrimpImage || sp.image}" alt="${sp.nameTh}" class="ecom-product-card__img" />
                <div class="ecom-product-card__badges">
                  ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์ม Verified</span>` : ''}
                  <span class="badge badge--ocean">${lot.listingType === 'ready_stock' ? 'พร้อมส่งทันที' : `พร้อมจับ ${lot.harvestDateStart}`}</span>
                  ${getColdChainBadge(lot.coldChainType)}
                </div>
              </div>

              <h1 class="page-title" style="font-size:1.3rem; margin-bottom:6px;">${sp.nameTh} คัดไซซ์ ${lot.sizeLabel} — ${lot.farmerName}</h1>
              <div class="text-sm text-muted" style="margin-bottom:10px;">
                ${icon('map-pin', 14)} ${districtText} • ${lot.pondName} • คงเหลือ <strong>${avail.toLocaleString()} กก.</strong> (ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.)
              </div>
              <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;">
                <span class="badge badge--gray">${icon('star', 12)} คะแนนรีวิว ${Number(lot.ratingAvg || 4.8).toFixed(1)}/5</span>
                <span class="badge badge--gray">${icon('check-circle', 12)} ปิดแล้ว ${Number(lot.completedDealsCount || 0)} ดีล</span>
                <span class="badge badge--gray">${icon('package', 12)} กำลังการผลิต ${Number(lot.monthlyCapacityKg || 0).toLocaleString()} กก./เดือน</span>
              </div>
              <p class="text-sm" style="margin:0 0 18px; color:var(--ink-secondary);">${lot.notes || 'กุ้งสดคัดไซซ์มาตรฐานจากฟาร์มโดยตรง'}</p>

              <form id="buyerPdpOrderForm" data-lot-id="${lot.id}">
                <div class="grid-2">
                  <div class="form-group">
                    <label class="form-label" for="pdpOrderVol">จำนวนที่ต้องการสั่งจอง (กก.)</label>
                    <input id="pdpOrderVol" class="form-control" type="number" min="${lot.moqKg}" max="${avail || lot.estimatedVolumeKg}" value="${volKg}" required />
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="pdpDestProv">จังหวัดปลายทางผู้ซื้อ</label>
                    ${renderProvinceCombobox({ id: 'pdpDestProv', provinces: state.provinces, selectedId: destProvId })}
                  </div>
                </div>
                <div class="grid-2">
                  <div class="form-group">
                    <label class="form-label" for="pdpColdChainType">ประเภทห้องเย็น (Cold-Chain)</label>
                    <select id="pdpColdChainType" class="form-control">
                      <option value="chilled" ${coldChainType === 'chilled' ? 'selected' : ''}>แช่เย็น (Chilled 2–8°C — เตือน >6 ชม.)</option>
                      <option value="frozen" ${coldChainType === 'frozen' ? 'selected' : ''}>แช่แข็ง (Frozen -18°C — ส่งระยะไกล)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="pdpTransportMode">รูปแบบการจัดการและขนส่ง</label>
                    <select id="pdpTransportMode" class="form-control">
                      <option value="cold_truck" ${transportMode === 'cold_truck' ? 'selected' : ''}>รถห้องเย็นพันธมิตร</option>
                      <option value="chilled_parcel" ${transportMode === 'chilled_parcel' ? 'selected' : ''}>พัสดุควบคุมอุณหภูมิ</option>
                      <option value="farm_own" ${transportMode === 'farm_own' ? 'selected' : ''}>รถฟาร์มส่งเอง / นัดรับหน้าบ่อ</option>
                    </select>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label" for="pdpOrderNote">หมายเหตุถึงฟาร์ม (วันรับสินค้า / สเปกเพิ่มเติม)</label>
                  <input id="pdpOrderNote" class="form-control" value="${draft.note || ''}" placeholder="เช่น ต้องการรับช่วงเช้ามืด แยกกล่องละ 30 กก." />
                </div>

                <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;">
                  <button type="submit" class="btn btn--coral" style="flex:1;">
                    ${icon('send', 16)} <span>ยืนยันส่งคำสั่งซื้อ / ขอใบเสนอราคา</span>
                  </button>
                  <button type="button" class="btn btn--line" data-action="contact-line" data-lot-id="${lot.id}">
                    ${icon('phone', 15)} <span>ติดต่อฟาร์ม LINE / โทร</span>
                  </button>
                </div>
              </form>
            </div>

            <div class="surface-card">
              <div class="landed-box">
                <div class="text-xs" style="opacity:0.85;">ต้นทุนถึงมือผู้ซื้อโดยประมาณ (${lc.coldChainLabel || (coldChainType === 'frozen' ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C')})</div>
                <div class="landed-box__value">${lc.landedCostLow.toFixed(2)} – ${lc.landedCostHigh.toFixed(2)} บ./กก.</div>
                <div class="text-xs" style="opacity:0.9;">
                  น้ำหนักส่งมอบสุทธิหลังหักสูญเสีย (${lc.lossLowPct}–${lc.lossHighPct}%): <strong>${lc.deliveredWeightLow}–${lc.deliveredWeightHigh} กก.</strong>
                </div>
              </div>

              ${
                lc.freshness.isAlert
                  ? `<div class="alert alert--${lc.freshness.level}">${icon('alert-triangle', 15)} <span><strong>${lc.freshness.title}</strong> — ${lc.freshness.detail || ''}</span></div>`
                  : `<div class="alert alert--success">${icon('check-circle', 15)} <span><strong>${lc.freshness.title}</strong> — ${lc.freshness.detail || `ระยะเวลาขนส่งประมาณ ${lc.transitHours} ชม.`}</span></div>`
              }

              <h3 style="margin:0 0 8px; font-size:0.95rem;">รายละเอียดต้นทุนต่อรอบสั่งซื้อ (${volKg.toLocaleString()} กก.)</h3>
              ${breakdownRows}
              <div class="text-xs text-muted" style="margin-top:10px;">
                * ไม่มีระบบตัดบัตรหรือชำระเงินออนไลน์ในเว็บ เจรจาและชำระเงินนอกระบบผ่าน LINE OA / โทรศัพท์โดยตรงกับฟาร์ม
              </div>
            </div>
          </div>
        `;
      }
    }

    const { speciesId = 'all', provinceId = 'all', coldChainType = 'all', search = '' } = uiContext.filters;
    const lots = state.lots.filter((l) => {
      if (speciesId !== 'all' && l.speciesId !== speciesId) return false;
      if (provinceId !== 'all' && l.provinceId !== provinceId) return false;
      if (coldChainType !== 'all' && (l.coldChainType || 'chilled') !== coldChainType) return false;
      if (search.trim() && !`${l.farmerName} ${l.sizeLabel} ${l.district || ''} ${l.province || ''}`.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });

    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">เลือกซื้อล็อตกุ้ง (Marketplace)</h1>
          <p class="page-sub">ตรวจสอบข้อมูลความน่าเชื่อถือฟาร์ม เลือกขนส่งแช่เย็น/แช่แข็ง คำนวณต้นทุนถึงมือ และส่งคำสั่งซื้อตรงถึงฟาร์ม</p>
        </div>
        <span class="badge ${isPro ? 'badge--coral' : 'badge--gray'}">
          ${isPro ? 'Buyer Pro (RFQ ไม่จำกัด • ล่วงหน้า 30 วัน)' : `Buyer Free (RFQ ${user.rfqUsedThisMonth}/${state.systemSettings.freeBuyerRfqQuotaPerMonth} • ล่วงหน้า 7 วัน)`}
        </span>
      </div>

      <div class="surface-card" style="margin-bottom:18px;">
        <div class="grid-4">
          <div class="form-group" style="margin:0;">
            <label class="form-label">ชนิดกุ้ง (4 ชนิดหลัก)</label>
            <select id="filterSpecies" class="form-control">
              <option value="all">ทุกชนิดกุ้ง</option>
              ${SHRIMP_SPECIES.map((s) => `<option value="${s.id}" ${speciesId === s.id ? 'selected' : ''}>${s.nameTh}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label">จังหวัดต้นทาง</label>
            ${renderProvinceCombobox({ id: 'filterProvince', provinces: state.provinces, selectedId: provinceId || 'all', includeAll: true, allLabel: 'ทุกจังหวัด' })}
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label">ประเภทขนส่งห้องเย็น</label>
            <select id="filterColdChain" class="form-control">
              <option value="all" ${coldChainType === 'all' ? 'selected' : ''}>ทั้งแช่เย็นและแช่แข็ง</option>
              <option value="chilled" ${coldChainType === 'chilled' ? 'selected' : ''}>แช่เย็น (2–8°C)</option>
              <option value="frozen" ${coldChainType === 'frozen' ? 'selected' : ''}>แช่แข็ง (-18°C)</option>
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label">ค้นหาชื่อฟาร์ม / อำเภอ / ไซซ์</label>
            <input id="filterSearch" class="form-control" value="${search}" placeholder="เช่น 45-55, บางปะกง" />
          </div>
        </div>
      </div>

      <div class="ecom-product-grid">
        ${lots
          .map((lot) => {
            const sp = getSpecies(lot.speciesId);
            const vis = isLotVisibleToUser(state, lot, user);
            const avail = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
            const provName = lot.province || getProvinceName(state, lot.provinceId);
            const districtText = lot.district ? `อ.${lot.district} จ.${provName}` : `จ.${provName}`;
            return `
              <article class="ecom-product-card">
                <div class="ecom-product-card__media">
                  <img src="${lot.shrimpImage || sp.image}" alt="${sp.nameTh}" class="ecom-product-card__img" />
                  <div class="ecom-product-card__badges">
                    ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์ม Verified</span>` : ''}
                    <span class="badge ${lot.listingType === 'ready_stock' ? 'badge--ocean' : 'badge--warning'}">
                      ${lot.listingType === 'ready_stock' ? 'พร้อมส่ง' : `พร้อมจับใน ${lot.daysUntilHarvest} วัน`}
                    </span>
                    ${getColdChainBadge(lot.coldChainType)}
                  </div>
                </div>
                <div class="ecom-product-card__body">
                  <div class="ecom-product-card__spec-tag">${icon('map-pin', 12)} ${districtText} • ${lot.pondName}</div>
                  <h3 class="ecom-product-card__title">${sp.nameTh} คัดไซซ์ ${lot.sizeLabel} — ${lot.farmerName}</h3>
                  <div style="display:flex; flex-wrap:wrap; gap:6px; margin:6px 0; font-size:0.76rem; color:var(--ink-secondary);">
                    <span class="badge badge--gray">${icon('star', 11)} ${Number(lot.ratingAvg || 4.8).toFixed(1)}/5</span>
                    <span class="badge badge--gray">${icon('check-circle', 11)} ปิดแล้ว ${Number(lot.completedDealsCount || 0)} ดีล</span>
                    <span class="badge badge--gray">${icon('package', 11)} กำลังการผลิต ${Number(lot.monthlyCapacityKg || 0).toLocaleString()} กก./เดือน</span>
                  </div>
                  <div class="ecom-product-card__stock">คงเหลือ <strong>${avail.toLocaleString()} กก.</strong> | ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.</div>
                  <div class="ecom-product-card__price-block">
                    <div class="text-xs text-muted">ราคาขายส่งหน้าฟาร์ม ${lot.priceCode ? `(โค้ด ${lot.priceCode})` : ''}</div>
                    <div class="ecom-product-card__price">${Number(lot.wholesalePricePerKg || lot.farmPricePerKg || 0).toLocaleString()} <span>บาท/กก.</span></div>
                    ${
                      lot.retailPricePerKg
                        ? `<div class="text-xs" style="color:var(--coral, #EA580C); font-weight:700; margin-top:2px;">ราคาขายปลีกอ้างอิง: ${Number(lot.retailPricePerKg).toLocaleString()} บาท/กก.</div>`
                        : ''
                    }
                    <div class="ecom-product-card__price-note">ติดต่อฟาร์มผ่าน LINE OA / โทรศัพท์ (ไม่มีตัดบัตรออนไลน์)</div>
                  </div>
                  ${
                    !vis.visible
                      ? `<div class="alert alert--warning" style="margin:6px 0 0; font-size:0.78rem;">${icon('lock', 14)} <span>${vis.lockedReason}</span></div>`
                      : `<div class="ecom-card-actions">
                          <button type="button" class="btn btn--orange btn--sm ecom-card-actions__btn" data-action="order-now" data-lot-id="${lot.id}">
                            ${icon('package', 14)} <span>Buy Now — สั่งซื้อเลย</span>
                          </button>
                          <button type="button" class="btn btn--outline-ocean btn--sm ecom-card-actions__btn" data-action="request-rfq" data-lot-id="${lot.id}">
                            ${icon('file-text', 14)} <span>ขอใบเสนอราคา</span>
                          </button>
                        </div>`
                  }
                </div>
              </article>`;
          })
          .join('')}
      </div>
    `;
  }

  if (tab === 'calculator') {
    const activeCold = uiContext.calc?.coldChainType === 'frozen' ? 'frozen' : 'chilled';
    return `
      <div class="surface-card" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <strong style="display:inline-flex; align-items:center; gap:6px;">${icon('thermometer', 16)} เลือกรูปแบบห้องเย็นสำหรับคำนวณต้นทุน (Cold-Chain Mode)</strong>
          <div class="text-xs text-muted">
            แช่เย็น (2–8°C) แจ้งเตือนความสดเมื่อขนส่งเกิน 6 ชม. • แช่แข็ง (-18°C) รองรับการส่งระยะไกลทั่วประเทศโดยไม่ติดเกณฑ์ 6 ชม.
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn ${activeCold === 'chilled' ? 'btn--primary' : 'btn--outline'} btn--sm" data-action="calc-cold-chain" data-cold-chain="chilled">
            ${icon('thermometer', 14)} <span>แช่เย็น (Chilled 2–8°C)</span>
          </button>
          <button type="button" class="btn ${activeCold === 'frozen' ? 'btn--coral' : 'btn--outline'} btn--sm" data-action="calc-cold-chain" data-cold-chain="frozen">
            ${icon('thermometer', 14)} <span>แช่แข็ง (Frozen -18°C)</span>
          </button>
        </div>
      </div>
      ${renderCalculatorView(state, user, uiContext.calc)}
    `;
  }

  if (tab === 'demands') {
    const speciesOpts = SHRIMP_SPECIES.map((s) => `<option value="${s.id}">${s.nameTh}</option>`).join('');
    const provOpts = state.provinces.map((p) => `<option value="${p.id}" ${p.id === user.provinceId ? 'selected' : ''}>${p.nameTh}</option>`).join('');
    const ownDemands = state.buyerDemands.filter((d) => d.buyerId === user.id);
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ประกาศความต้องการซื้อ (Buyer Demand)</h1>
          <p class="page-sub">${isPro ? 'สิทธิ์ Buyer Pro: ประกาศได้ไม่จำกัด และขึ้นอันดับต้นในหน้าจับคู่ของฟาร์ม' : 'สิทธิ์ Buyer Free: ประกาศได้สูงสุด 1 รายการ'}</p>
        </div>
      </div>
      <form id="buyerDemandForm" class="surface-card" style="margin-bottom:18px;">
        <div class="grid-4">
          <div class="form-group" style="margin:0;"><label class="form-label">ชนิดกุ้ง</label><select id="demSpeciesId" class="form-control">${speciesOpts}</select></div>
          <div class="form-group" style="margin:0;"><label class="form-label">ปริมาณ (กก.)</label><input id="demVolumeKg" class="form-control" type="number" value="500" required /></div>
          <div class="form-group" style="margin:0;"><label class="form-label">จังหวัดปลายทาง</label>${renderProvinceCombobox({ id: 'demDestProv', provinces: state.provinces, selectedId: user.provinceId || 'chachoengsao' })}</div>
          <div class="form-group" style="margin:0;"><label class="form-label">งบต้นทุนถึงมือสูงสุด (บ./กก.)</label><input id="demMaxPrice" class="form-control" type="number" value="190" required /></div>
        </div>
        <button type="submit" class="btn btn--primary" style="margin-top:12px;">ลงประกาศความต้องการซื้อ</button>
      </form>
      <div class="surface-card">
        <h2 class="card-title">ประกาศของฉัน (${ownDemands.length} รายการ)</h2>
        ${ownDemands.map((d) => `<div class="list-row"><div><strong>${getSpecies(d.speciesId).nameTh}</strong> • ${d.volumeKg} กก. • งบ ≤ ${d.maxLandedPricePerKg} บ./กก.</div><span class="badge badge--ocean">${d.status}</span></div>`).join('') || '<p class="text-muted">ยังไม่มีประกาศ</p>'}
      </div>
    `;
  }

  if (tab === 'deals') {
    const buyerNotis = (state.notifications || []).filter((n) => n.targetUserId === user.id || (n.role === 'buyer' && !n.targetUserId));
    const unreadBuyerCount = buyerNotis.filter((n) => !n.read).length;
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">คำสั่งซื้อและการติดตามสถานะ</h1>
          <p class="page-sub">ติดตามสถานะคำสั่งซื้อแบบเรียลไทม์ พร้อมแจ้งเตือนทันทีเมื่อฟาร์มกดยืนยันรับออเดอร์ (เจรจาผ่าน LINE OA / โทรศัพท์)</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${unreadBuyerCount > 0 ? `<button type="button" class="btn btn--outline btn--sm" data-action="mark-notis-read">${icon('check', 14)} <span>อ่านแจ้งเตือนทั้งหมด (${unreadBuyerCount})</span></button>` : ''}
          ${isPro ? `<button type="button" class="btn btn--outline btn--sm" data-action="export-buyer-csv">${icon('download', 15)} <span>Export Excel / CSV</span></button>` : ''}
        </div>
      </div>

      ${
        buyerNotis.length
          ? `
        <div class="surface-card" style="margin-bottom:18px; border-left:4px solid var(--ocean-primary);">
          <h2 class="card-title" style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
            ${icon('bell', 16)} <span>การแจ้งเตือนคำสั่งซื้อจากฟาร์ม (${unreadBuyerCount} ใหม่)</span>
          </h2>
          ${buyerNotis
            .slice(0, 6)
            .map(
              (n) => `
              <div class="list-row" style="${!n.read ? 'background:var(--ocean-soft); padding:9px 12px; border-radius:var(--radius-sm); margin-bottom:6px;' : ''}">
                <div>
                  <div style="font-weight:700; font-size:0.88rem; display:flex; align-items:center; gap:6px;">
                    <span>${n.title || 'อัปเดตคำสั่งซื้อ'}</span>
                    ${!n.read ? '<span class="badge badge--coral">ใหม่</span>' : ''}
                  </div>
                  <div class="text-sm text-muted">${n.message}</div>
                </div>
                <span class="text-xs text-muted">${formatBangkokDateTime(n.at || n.created_at)}</span>
              </div>`
            )
            .join('')}
        </div>`
          : ''
      }

      ${myDeals.map((d) => renderDealCard(state, d, user)).join('') || '<div class="surface-card">ยังไม่มีรายการคำสั่งซื้อ</div>'}
    `;
  }

  if (tab === 'receiving') {
    const recDeals = myDeals.filter((d) => d.status === 'Delivered' || d.status === 'Completed');
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ตรวจรับสินค้าปลายทางและรีวิว (Receiving &amp; QC)</h1>
          <p class="page-sub">บันทึกน้ำหนักรับจริง อุณหภูมิ เลข APD (กุ้งทะเล) และให้คะแนนรีวิวแยก 3 ฝ่าย: ฟาร์ม / ทีมคนงาน / ผู้ขนส่ง</p>
        </div>
      </div>
      ${recDeals.map((d) => renderDealCard(state, d, user)).join('') || '<div class="surface-card">ยังไม่มีรายการรอตรวจรับ</div>'}
    `;
  }

  // pro_upgrade — แจ้งความประสงค์อัปเกรดนอกระบบผ่าน LINE OA / โทรศัพท์ (ไม่มีระบบตัดบัตรหรือชำระเงินออนไลน์ในเว็บ)
  const chargeAmount = !user.hasUsedProPromo
    ? Number(state.systemSettings.proFirstMonthPromoPrice || 290)
    : Number(state.systemSettings.proMonthlyPrice || 490);

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">อัปเกรดสมาชิก Buyer Pro (แจ้งอัปเกรดนอกระบบผ่าน LINE OA / โทรศัพท์)</h1>
        <p class="page-sub">ปลดล็อกสั่งจองไม่จำกัด เห็นล็อตล่วงหน้า 30 วัน และเทียบต้นทุนถึงมือได้สูงสุด 5 ฟาร์มพร้อมกัน</p>
      </div>
      <span class="badge ${isPro ? 'badge--green' : 'badge--gray'}">
        ${isPro ? 'สถานะปัจจุบัน: Buyer Pro (ใช้งานอยู่)' : 'สถานะปัจจุบัน: Buyer Free'}
      </span>
    </div>

    <div class="grid-2" style="align-items:start;">
      <div class="surface-card">
        <span class="badge badge--coral">สิทธิประโยชน์สมาชิก Buyer Pro</span>
        <h2 style="margin:10px 0 4px;">Buyer Pro — ${state.systemSettings.proMonthlyPrice} บาท/เดือน</h2>
        <p class="text-ocean" style="font-weight:700; margin:0 0 12px;">
          ${!user.hasUsedProPromo ? `โปรโมชันเดือนแรกเพียง ${chargeAmount} บาท (ประหยัด ${state.systemSettings.proMonthlyPrice - chargeAmount} บาท)` : `อัตราต่ออายุปกติ ${chargeAmount} บาท/เดือน`}
        </p>
        <ul class="clean-list">
          <li>ส่งคำสั่งซื้อ / ขอใบเสนอราคาได้ไม่จำกัด (Free จำกัด ${state.systemSettings.freeBuyerRfqQuotaPerMonth} ครั้ง/เดือน)</li>
          <li>เห็นล็อตกุ้งเปิดจองล่วงหน้าสูงสุด ${state.systemSettings.proBuyerPreHarvestDays} วันก่อนจับ</li>
          <li>เปรียบเทียบต้นทุนถึงมือพร้อมกันสูงสุด 5 ฟาร์ม</li>
          <li>ส่งออกประวัติคำสั่งซื้อเป็น Excel / CSV ได้ตลอดเวลา</li>
        </ul>
      </div>

      <div class="surface-card surface-card--highlight">
        ${
          isPro
            ? `
          <div style="text-align:center; padding:24px 12px;">
            <div style="color:var(--success); margin-bottom:10px;">${icon('check-circle', 42)}</div>
            <h2 style="margin:0 0 6px;">คุณเป็นสมาชิก Buyer Pro เรียบร้อยแล้ว</h2>
            <p class="text-sm text-muted" style="margin:0 0 16px;">สิทธิ์การใช้งานแบบ Pro เปิดทำงานครบทุกฟีเจอร์แล้ว สามารถสั่งจองล็อตกุ้งได้ไม่จำกัดทันที</p>
            <button type="button" class="btn btn--coral" data-portal-tab="marketplace">ไปเลือกซื้อล็อตกุ้งทันที</button>
          </div>`
            : `
          <h2 style="margin:0 0 8px; font-size:1.1rem;">ขั้นตอนการอัปเกรดสิทธิ์ Buyer Pro (นอกระบบ)</h2>
          <div class="alert alert--info" style="margin-bottom:14px;">
            <strong>ไม่มีระบบตัดบัตรหรือชำระเงินออนไลน์ในเว็บ</strong><br />
            กดแจ้งความประสงค์ด้านล่าง แล้วติดต่อทีมแอดมินทาง <strong>LINE OA: @shrimpmarket_oa</strong> หรือโทร <strong>02-000-1122</strong> เพื่อยืนยันและเปิดสิทธิ์ Pro ทันที
          </div>
          <p class="text-sm" style="margin:0 0 14px;">
            อัตราค่าบริการ: <strong style="color:var(--coral); font-size:1.05rem;">${chargeAmount.toLocaleString()} บาท</strong>
            (${!user.hasUsedProPromo ? 'โปรเดือนแรก 290 บ. เดือนถัดไป 490 บ.' : 'รายเดือนปกติ'})
          </p>
          ${
            user.proRequestPending
              ? `<div class="alert alert--success" style="margin-bottom:12px;">${icon('check-circle', 15)} <span>ส่งคำขออัปเกรด Pro ถึง Admin เรียบร้อยแล้ว กรุณาติดต่อ LINE OA @shrimpmarket_oa เพื่อยืนยันการเปิดสิทธิ์</span></div>`
              : `<button type="button" class="btn btn--coral btn--block" data-action="request-pro" style="margin-bottom:10px;">
                  ${icon('award', 16)} <span>แจ้งความประสงค์อัปเกรด Buyer Pro ถึง Admin</span>
                </button>`
          }
          <button type="button" class="btn btn--line btn--block" data-action="contact-admin-line">
            ${icon('message-square', 16)} <span>ติดต่อ LINE OA / โทรศัพท์ทีมงานเพื่อเปิดสิทธิ์</span>
          </button>`
        }
      </div>
    </div>
  `;
}

/* ========================= CREW LEADER PORTAL ========================= */
function renderCrewTab(state, user, tab) {
  const crew = state.crews[0];
  const bookings = state.crewBookings;

  if (tab === 'job_requests') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">งานที่ถูกจองเข้ามา (Job Requests)</h1>
          <p class="page-sub">กรุณาตอบรับหรือปฏิเสธภายใน ${state.systemSettings.crewResponseTimeoutHours} ชม. (ระบบกันจองซ้อนวัน BR-09)</p>
        </div>
      </div>
      ${bookings
        .map(
          (b) => `
          <div class="surface-card" style="margin-bottom:14px;">
            <div class="deal-card__head">
              <strong>${b.id} — ${b.farmerName} (ล็อต ${b.lotId})</strong>
              <span class="badge ${b.status === 'Accepted' || b.status === 'Completed' ? 'badge--green' : 'badge--warning'}">${b.status}</span>
            </div>
            <p class="text-sm text-muted">วันจับ: ${b.harvestDate} • ปริมาณคาดการณ์: ${b.estimatedVolumeKg.toLocaleString()} กก. • ค่าจ้าง: ${b.rateAmount.toLocaleString()} บาท</p>
            <div class="action-row">
              ${
                b.status === 'Pending'
                  ? `<button type="button" class="btn btn--primary btn--sm" data-action="crew-respond" data-booking-id="${b.id}" data-decision="Accepted">รับงาน</button>
                     <button type="button" class="btn btn--danger btn--sm" data-action="crew-respond" data-booking-id="${b.id}" data-decision="Rejected">ปฏิเสธงาน</button>`
                  : ''
              }
            </div>
          </div>`
        )
        .join('')}
    `;
  }

  if (tab === 'schedule') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">ปฏิทินวันว่างและพื้นที่รับงาน (PDPA Team-Level)</h1>
          <p class="page-sub">เก็บเฉพาะจำนวนคนและทักษะระดับทีม ไม่เก็บข้อมูลส่วนบุคคลรายคนตาม PDPA</p>
        </div>
      </div>
      <div class="surface-card">
        <h2 class="card-title">${crew.teamName}</h2>
        <div class="grid-2 text-sm">
          <div>หัวหน้าทีม: <strong>${crew.leaderName}</strong></div>
          <div>จำนวนคนในทีม: <strong>${crew.headcount} คน</strong></div>
          <div>ทักษะ: <strong>${crew.skills.join(', ')}</strong></div>
          <div>อัตราค่าแรง: <strong>${crew.rateLabel}</strong></div>
          <div>อำเภอที่รับงาน: <strong>${(crew.districts || [crew.district]).filter(Boolean).join(', ')}</strong></div>
          <div>วันว่างที่เปิดรับงาน: <strong>${(crew.availableDates || []).join(', ')}</strong></div>
        </div>
      </div>
    `;
  }

  if (tab === 'harvest_log') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">บันทึกผลชั่งจริงและคัดไซซ์หน้าบ่อ (Harvest &amp; QC Log)</h1>
          <p class="page-sub">หากน้ำหนักชั่งจริงน้อยกว่ายอดจองรวม ระบบจะแจ้งเตือนดีลที่เกี่ยวข้องอัตโนมัติ (BR-07)</p>
        </div>
      </div>
      ${bookings
        .map(
          (b) => `
          <div class="surface-card" style="margin-bottom:14px;">
            <div class="deal-card__head"><strong>${b.id} — ${b.farmerName} (${b.harvestDate})</strong><span class="badge badge--ocean">${b.status}</span></div>
            ${
              b.actualWeighing
                ? `<div class="alert alert--success">บันทึกผลชั่งจริงแล้ว: ${b.actualWeighing.actualWeighedKg.toLocaleString()} กก. — ${b.actualWeighing.qualityNote}</div>`
                : `<button type="button" class="btn btn--coral btn--sm" data-action="open-weighing" data-booking-id="${b.id}">บันทึกน้ำหนักชั่งจริงหน้าบ่อ</button>`
            }
          </div>`
        )
        .join('')}
    `;
  }

  return `
    <div class="page-head"><h1 class="page-title">คะแนนรีวิวทีมคนงาน</h1></div>
    <div class="surface-card">
      ${state.reviews.map((r) => `<div class="list-row"><div><strong>${r.buyerName}</strong><div class="text-sm text-muted">${r.comment || '-'}</div></div><span class="badge badge--green">คะแนนทีม ${r.crewScore}/5</span></div>`).join('')}
    </div>
  `;
}

/* ========================= TRANSPORT PROVIDER PORTAL ========================= */
function renderTransportTab(state, user, tab) {
  const deals = state.deals.filter((d) => d.transportMode !== 'farm_own');
  const tr = state.transporters[0];

  if (tab === 'fleet_settings') {
    return `
      <div class="page-head"><h1 class="page-title">ตั้งค่ารถและเรทราคาขนส่ง</h1></div>
      <div class="surface-card">
        <h2 class="card-title">${tr.companyName}</h2>
        <p class="text-sm text-muted">${tr.vehicleType}</p>
        <div class="text-sm">เส้นทางหลัก: <strong>${tr.routes.join(', ')}</strong> • ราคากลางอ้างอิง: <strong>${tr.baseRatePerTrip.toLocaleString()} บาท/เที่ยว</strong></div>
      </div>
    `;
  }

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">${tab === 'quote_requests' ? 'งานขอราคาขนส่ง (Quote Requests)' : tab === 'transit_temp' ? 'อัปเดตสถานะและอุณหภูมิห้องเย็น (แช่เย็น 2–8°C / แช่แข็ง -18°C)' : 'ตารางงานจัดส่งของฉัน'}</h1>
        <p class="page-sub">เสนอราคาค่าขนส่งจริงต่องาน และบันทึกอุณหภูมิตู้แช่ตลอดเส้นทาง</p>
      </div>
    </div>
    ${deals
      .map(
        (d) => `
        <div class="surface-card" style="margin-bottom:14px;">
          <div class="deal-card__head">
            <strong>${d.id} — ${getProvinceName(state, d.originProvinceId)} ถึง ${getProvinceName(state, d.destinationProvinceId)} (${d.volumeKg.toLocaleString()} กก.) ${getColdChainBadge(d.coldChainType)}</strong>
            <span class="badge badge--ocean">${DEAL_STATUS_LABELS[d.status]}</span>
          </div>
          <form class="transport-quote-form" data-deal-id="${d.id}" style="display:flex; flex-wrap:wrap; gap:10px; align-items:flex-end;">
            <div class="form-group" style="margin:0; flex:1; min-width:150px;"><label class="form-label">ราคาขนส่งจริง (บาท/เที่ยว)</label><input class="form-control tq-baht" type="number" value="${d.transportQuoteBaht}" required /></div>
            <div class="form-group" style="margin:0; flex:1; min-width:140px;"><label class="form-label">อุณหภูมิห้องเย็น (°C)</label><input class="form-control tq-temp" type="number" step="0.1" value="${d.recordedTempC ?? (d.coldChainType === 'frozen' ? -18 : 3.2)}" /></div>
            <button type="submit" class="btn btn--primary btn--sm">บันทึกใบเสนอราคา/อุณหภูมิ</button>
            ${d.status === 'Packing_Ready' ? `<button type="button" class="btn btn--coral btn--sm" data-action="deal-step" data-deal-id="${d.id}" data-next="In_Transit">เริ่มขนส่ง</button>` : ''}
            ${d.status === 'In_Transit' ? `<button type="button" class="btn btn--coral btn--sm" data-action="deal-step" data-deal-id="${d.id}" data-next="Delivered">ถึงปลายทางแล้ว</button>` : ''}
          </form>
        </div>`
      )
      .join('')}
  `;
}

/* ========================= ADMIN & SUPER ADMIN PORTAL ========================= */
function renderAdminTab(state, user, tab) {
  const kpi = computeKpiDashboard(state);

  if (tab === 'kpi_dashboard') {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">แดชบอร์ด KPI และรายได้แพลตฟอร์ม</h1>
          <p class="page-sub">แสดงรายได้จริงจาก 2 ทางเท่านั้น (Buyer Pro 490/290 บ. และค่าประสานงานขนส่งพันธมิตร 150 บ./ดีล) แยกจากข้อมูลตัวอย่าง is_sample เสมอ (BR-11 / BR-18)</p>
        </div>
        <button type="button" class="btn btn--outline btn--sm" data-action="export-admin-csv">${icon('download', 15)} <span>Export CSV</span></button>
      </div>
      <div class="alert alert--info">
        <strong>ผลจริง (Real Data — ไม่รวม is_sample):</strong>
        GMV <strong>${kpi.real.gmv.toLocaleString()} บ.</strong> • ดีลสำเร็จ <strong>${kpi.real.completedDeals}</strong> • รายได้ Buyer Pro <strong>${kpi.real.proRevenue.toLocaleString()} บ.</strong> • รายได้ขนส่งพันธมิตร (${state.systemSettings.partnerTransportFeePerDeal} บ./ดีล ไม่นับรถฟาร์มเอง) <strong>${kpi.real.transportRevenue.toLocaleString()} บ.</strong>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-card__label">GMV (ตัวอย่าง is_sample)</div><div class="kpi-card__value">${kpi.sample.gmv.toLocaleString()} บ.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">รายได้สมาชิก Pro (ตัวอย่าง)</div><div class="kpi-card__value">${kpi.sample.proRevenue.toLocaleString()} บ./ด.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">ค่าประสานงานขนส่งพันธมิตร</div><div class="kpi-card__value">${kpi.sample.transportRevenue.toLocaleString()} บ.</div></div>
        <div class="kpi-card"><div class="kpi-card__label">เป้าหมายปีแรก (BRD)</div><div class="kpi-card__value">${kpi.targets.year1DealsPerMonth} ดีล/ด.</div></div>
      </div>
    `;
  }

  if (tab === 'verify_queue') {
    const farmers = state.users.filter((u) => u.role === 'farmer');
    return `
      <div class="page-head"><h1 class="page-title">อนุมัติป้าย Verified (ตรวจเอกสาร จสค. 13 หลัก &amp; APD)</h1></div>
      <div class="surface-card">
        ${farmers
          .map(
            (f) => `
            <div class="list-row">
              <div><strong>${f.name}</strong><div class="text-xs text-muted">อ.${f.district || '-'} จ.${f.province || getProvinceName(state, f.provinceId)} • จสค.: ${f.apdSubmission?.jorsorkor13 || '-'} • APD: ${f.apdSubmission?.sampleApdNo || '-'}</div></div>
              ${f.verified ? `<span class="badge badge--green">${icon('shield-check', 13)} Verified</span>` : `<button type="button" class="btn btn--primary btn--sm" data-action="admin-verify-farm" data-user-id="${f.id}">อนุมัติ Verified</button>`}
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  if (tab === 'network_db') {
    return `
      <div class="page-head">
        <div><h1 class="page-title">ฐานข้อมูลทีมคนงานและผู้ขนส่งในเครือข่าย</h1></div>
        <button type="button" class="btn btn--outline btn--sm" data-action="open-worker-apply">${icon('user-plus', 15)} <span>เพิ่มทีมคนงานใหม่</span></button>
      </div>
      <div class="grid-2">
        <div class="surface-card">
          <h2 class="card-title">ทีมคนงาน (${state.crews.length} ทีม)</h2>
          ${state.crews
            .map(
              (c) => `
            <div class="list-row">
              <div>
                <strong>${c.teamName}</strong>
                <div class="text-xs text-muted">อ.${c.district || '-'} จ.${c.province || getProvinceName(state, c.provinceId)} • ${c.headcount} คน • ${(c.skills || []).join(', ')} • ${c.rateLabel}</div>
              </div>
              <span class="badge ${c.verified ? 'badge--green' : 'badge--warning'}">${c.verified ? 'Verified' : 'รอตรวจ'}</span>
            </div>`
            )
            .join('')}
        </div>
        <div class="surface-card">
          <h2 class="card-title">ผู้ขนส่งห้องเย็น (${state.transporters.length} ราย)</h2>
          ${state.transporters.map((t) => `<div class="list-row"><div><strong>${t.companyName}</strong><div class="text-xs text-muted">${t.vehicleType}</div></div><span class="badge badge--green">Verified</span></div>`).join('')}
        </div>
      </div>
    `;
  }

  if (tab === 'pro_manage') {
    const buyers = state.users.filter((u) => u.role === 'buyer');
    return `
      <div class="page-head"><h1 class="page-title">เปิดสิทธิ์ Buyer Pro (490 บ. / โปรเดือนแรก 290 บ.)</h1></div>
      <div class="surface-card">
        ${buyers
          .map(
            (b) => `
            <div class="list-row">
              <div><strong>${b.name}</strong> ${b.proRequestPending ? '<span class="badge badge--coral">แจ้งขออัปเกรด</span>' : ''}<div class="text-xs text-muted">สิทธิ์ปัจจุบัน: ${b.tier.toUpperCase()} • ใช้โปร 290 แล้ว: ${b.hasUsedProPromo ? 'ใช่' : 'ยัง'}</div></div>
              ${b.tier === 'pro' ? `<button type="button" class="btn btn--outline btn--sm" data-action="admin-set-tier" data-user-id="${b.id}" data-tier="free">ปรับเป็น Free</button>` : `<button type="button" class="btn btn--coral btn--sm" data-action="admin-set-tier" data-user-id="${b.id}" data-tier="pro">เปิดสิทธิ์ Buyer Pro</button>`}
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  if (tab === 'system_settings') {
    const s = state.systemSettings;
    return `
      <div class="page-head"><h1 class="page-title">ตั้งค่าตารางราคาตลาดและพารามิเตอร์ระบบ (System Settings)</h1></div>
      <form id="superAdminSettingsForm" class="surface-card" style="margin-bottom:18px;">
        <h2 class="card-title">พารามิเตอร์ระบบหลัก (บันทึกทุกการแก้ไขลง Admin Logs)</h2>
        <div class="grid-3">
          <div class="form-group"><label class="form-label">ราคา Buyer Pro (บ./เดือน)</label><input id="setProPrice" class="form-control" type="number" value="${s.proMonthlyPrice}" /></div>
          <div class="form-group"><label class="form-label">โปรเดือนแรก Pro (บ./เดือน)</label><input id="setProPromo" class="form-control" type="number" value="${s.proFirstMonthPromoPrice}" /></div>
          <div class="form-group"><label class="form-label">ค่าประสานงานขนส่งพันธมิตร (บ./ดีล)</label><input id="setTransportFee" class="form-control" type="number" value="${s.partnerTransportFeePerDeal}" /></div>
          <div class="form-group"><label class="form-label">โควตา RFQ ผู้ซื้อ Free (ครั้ง/เดือน)</label><input id="setFreeRfq" class="form-control" type="number" value="${s.freeBuyerRfqQuotaPerMonth}" /></div>
          <div class="form-group"><label class="form-label">ทีมคนงานต้องตอบรับภายใน (ชม.)</label><input id="setCrewHours" class="form-control" type="number" value="${s.crewResponseTimeoutHours}" /></div>
          <div class="form-group"><label class="form-label">เกณฑ์เตือนความสด (ชม.)</label><input id="setMaxHours" class="form-control" type="number" value="${s.freshnessMaxTransitHours}" /></div>
        </div>
        <button type="submit" class="btn btn--coral">บันทึกการตั้งค่าระบบ</button>
      </form>

      <div class="grid-2">
        <div class="surface-card">
          <h2 class="card-title">ตารางราคาอ้างอิงกระทรวงพาณิชย์</h2>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>ชนิด / ไซซ์</th><th>ราคา (บ./กก.)</th><th>บันทึก</th></tr></thead>
              <tbody>
                ${state.referencePrices
                  .map(
                    (r) => `
                    <tr>
                      <td>${getSpecies(r.speciesId).nameTh} (${r.sizeLabel})</td>
                      <td><input class="form-control ref-price-input" data-ref-id="${r.id}" type="number" value="${r.refPricePerKg}" style="min-width:85px;" /></td>
                      <td><button type="button" class="btn btn--primary btn--sm" data-action="admin-save-ref" data-ref-id="${r.id}">บันทึก</button></td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <form id="adminAddProvinceForm" class="surface-card">
          <h2 class="card-title">เพิ่มจังหวัดเข้าระบบ (FR-26)</h2>
          <div class="form-group"><label class="form-label">ชื่อจังหวัด</label><input id="newProvName" class="form-control" placeholder="เช่น จันทบุรี, สุราษฎร์ธานี" required /></div>
          <div class="form-group"><label class="form-label">ภูมิภาค</label><select id="newProvRegion" class="form-control"><option value="ตะวันออก">ตะวันออก</option><option value="กลาง">กลาง</option><option value="ใต้">ใต้</option><option value="เหนือ">เหนือ</option><option value="อีสาน">อีสาน</option></select></div>
          <button type="submit" class="btn btn--primary btn--sm">เพิ่มจังหวัด</button>
        </form>
      </div>
    `;
  }

  // security_logs
  return `
    <div class="page-head"><h1 class="page-title">บันทึกความปลอดภัยและ Admin Logs</h1></div>
    <div class="grid-2">
      <div class="surface-card">
        <h2 class="card-title">Security Logs (การเข้าสู่ระบบ &amp; ล็อกบัญชี)</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>เวลา</th><th>เหตุการณ์</th><th>บัญชี</th><th>รายละเอียด</th></tr></thead>
            <tbody>
              ${(state.securityLogs || [])
                .map(
                  (l) => `<tr><td class="text-xs">${formatBangkokDateTime(l.at || l.created_at)}</td><td><span class="badge ${l.event.includes('LOCKED') || l.event.includes('FAILED') ? 'badge--danger' : 'badge--ocean'}">${l.event}</span></td><td>${l.actor}</td><td class="text-xs">${l.detail}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div class="surface-card">
        <h2 class="card-title">Admin Audit Logs</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>เวลา</th><th>การกระทำ</th><th>รายละเอียด</th></tr></thead>
            <tbody>
              ${state.adminLogs.map((l) => `<tr><td class="text-xs">${formatBangkokDateTime(l.at || l.created_at)}</td><td><span class="badge badge--ocean">${l.action}</span></td><td class="text-xs">${l.detail}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
