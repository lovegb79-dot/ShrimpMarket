/**
 * ShrimpMarket — หน้าร้านตลาดกลางซื้อขายกุ้งออนไลน์สาธารณะ (Public Marketplace First)
 *
 * ออกแบบให้เปิดมาเป็นตลาดกลางซื้อขายกุ้งออนไลน์ทันที ไม่ใช่สไลด์พรีเซนต์งาน:
 * 1. ตลาดล็อตกุ้ง (ค้นหา กรองชนิด/จังหวัด/ล่วงหน้า-พร้อมส่ง และกดคำนวณต้นทุนหรือขอ RFQ)
 * 2. คำนวณต้นทุนถึงมือ (คำนวณค่ากุ้ง + แรงงาน + น้ำแข็ง + กล่อง + ขนส่ง + % สูญเสีย ได้ทันที)
 * 3. ทีมคนงานจับ-คัด-แพ็ก (รายชื่อทีม พื้นที่อำเภอ เรทราคา และวันว่าง)
 * 4. ขนส่งห้องเย็น (เทียบวิธีขนส่งและรายชื่อผู้ให้บริการรถห้องเย็น/พัสดุแช่เย็น)
 * 5. ราคากลาง & กราฟย้อนหลัง (กราฟเส้น SVG แยกไซซ์ 30, 40, 50, 60 ตัว/กก. + ตารางกระทรวงพาณิชย์)
 *
 * - ใช้ Vector SVG Icons เท่านั้น (ห้ามใช้ Emoji)
 * - ซ่อนทางเข้า Admin Portal ไว้เป็นลิงก์ขนาดเล็กที่มุมล่างสุดของ Footer เท่านั้น
 */

import { icon } from './icons.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { calculateLandedCost } from '../core/landedCost.js';
import { renderCalculatorView } from './views_calculator.js';
import { getLots } from '../services/db.js';
import { SHRIMP_SPECIES } from '../data/seed.js';

export const PUBLIC_TABS = Object.freeze([
  { id: 'public_market', label: 'ตลาดล็อตกุ้ง', icon: 'store' },
  { id: 'public_calculator', label: 'คำนวณต้นทุนถึงมือ', icon: 'calculator' },
  { id: 'public_crews', label: 'ทีมคนงานจับ-คัด-แพ็ก', icon: 'users' },
  { id: 'public_transport', label: 'ขนส่งห้องเย็น', icon: 'truck' },
  { id: 'public_prices', label: 'ราคากลาง & กราฟย้อนหลัง', icon: 'trending-up' },
]);

/**
 * สร้างกราฟเส้น SVG แสดงราคากลางกุ้งขาวย้อนหลังแยกไซซ์ 30, 40, 50, 60 ตัว/กก.
 */
function renderReferencePriceSvgChart(referencePrices) {
  const targetSizes = [
    { match: '30', label: '30 ตัว/กก.', color: '#0F4C81' },
    { match: '40', label: '40 ตัว/กก.', color: '#0284C7' },
    { match: '50', label: '50 ตัว/กก.', color: '#EA580C' },
    { match: '60', label: '60 ตัว/กก.', color: '#15803D' },
  ];

  const series = targetSizes
    .map((t) => {
      const row = referencePrices.find((r) => r.speciesId === 'whiteleg' && String(r.sizeLabel).includes(t.match));
      if (!row || !Array.isArray(row.history) || row.history.length < 2) return null;
      return { ...t, values: row.history, latest: row.refPricePerKg };
    })
    .filter(Boolean);

  if (!series.length) return '';

  const allVals = series.flatMap((s) => s.values);
  const minY = Math.floor((Math.min(...allVals) - 10) / 10) * 10;
  const maxY = Math.ceil((Math.max(...allVals) + 10) / 10) * 10;
  const W = 720;
  const H = 260;
  const padL = 52;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xLabels = ['5 สัปดาห์ก่อน', '4 สัปดาห์ก่อน', '3 สัปดาห์ก่อน', '2 สัปดาห์ก่อน', 'สัปดาห์ก่อน', 'ล่าสุด'];

  const yToPx = (val) => padT + plotH - ((val - minY) / Math.max(1, maxY - minY)) * plotH;
  const xToPx = (idx, len) => padL + (idx / Math.max(1, len - 1)) * plotW;

  const ySteps = 4;
  const gridLines = Array.from({ length: ySteps + 1 }, (_, i) => {
    const val = Math.round(minY + ((maxY - minY) * i) / ySteps);
    const y = yToPx(val);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="4 4" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#64748B">${val}</text>
    `;
  }).join('');

  const xAxisLabels = xLabels
    .map((lbl, i) => `<text x="${xToPx(i, xLabels.length).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#64748B">${lbl}</text>`)
    .join('');

  const paths = series
    .map((s) => {
      const pts = s.values.map((v, i) => `${xToPx(i, s.values.length).toFixed(1)},${yToPx(v).toFixed(1)}`);
      const dots = s.values
        .map(
          (v, i) =>
            `<circle cx="${xToPx(i, s.values.length).toFixed(1)}" cy="${yToPx(v).toFixed(1)}" r="4" fill="#FFFFFF" stroke="${s.color}" stroke-width="2.2"><title>${s.label}: ${v} บ./กก.</title></circle>`
        )
        .join('');
      return `<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}" />${dots}`;
    })
    .join('');

  const legend = series
    .map(
      (s) => `
      <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.82rem; font-weight:600; color:var(--ink-primary);">
        <span style="width:12px; height:4px; border-radius:2px; background:${s.color}; display:inline-block;"></span>
        ${s.label} (${s.latest} บ./กก.)
      </span>`
    )
    .join('');

  return `
    <div class="card" style="margin-bottom:20px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <h3 class="section-title" style="margin:0;">กราฟราคากลางกุ้งขาวแวนนาไมย้อนหลัง (แยกไซซ์ 30 / 40 / 50 / 60 ตัว/กก.)</h3>
          <div class="text-xs text-muted">หน่วย: บาท/กิโลกรัม • อ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์ และตลาดทะเลไทย</div>
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap;">${legend}</div>
      </div>
      <div style="width:100%; overflow-x:auto;">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; min-width:520px; height:auto; display:block;" role="img" aria-label="กราฟราคากลางกุ้งขาวย้อนหลัง">
          ${gridLines}
          ${xAxisLabels}
          ${paths}
        </svg>
      </div>
    </div>
  `;
}

/**
 * แสดงแท็บ 1: ตลาดล็อตกุ้ง (ค้นหา กรอง และดูการ์ดล็อตกุ้งสดจากฟาร์ม)
 */
function renderPublicMarketTab(state, filters) {
  const { speciesId = 'all', provinceId = 'all', listingType = 'all', search = '' } = filters || {};
  const lots = getLots({ speciesId, provinceId, search }).filter((lot) => {
    if (listingType !== 'all' && lot.listingType !== listingType) return false;
    return true;
  });

  const speciesOptions = SHRIMP_SPECIES.map(
    (sp) => `<option value="${sp.id}" ${speciesId === sp.id ? 'selected' : ''}>${sp.nameTh}</option>`
  ).join('');
  const provinceOptions = state.provinces
    .map((p) => `<option value="${p.id}" ${provinceId === p.id ? 'selected' : ''}>${p.nameTh}</option>`)
    .join('');

  const cardsHtml = lots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const provName = getProvinceName(state, lot.provinceId);
      const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
      const est = calculateLandedCost(
        {
          weightKg: Math.min(1000, Math.max(lot.moqKg || 100, availKg || 500)),
          farmPricePerKg: lot.farmPricePerKg,
          originProvinceId: lot.provinceId,
          destinationProvinceId: 'bangkok',
          transportMode: 'cold_truck',
        },
        state
      );

      return `
        <article class="lot-card">
          <div class="lot-card__img-wrap">
            <img src="${lot.shrimpImage || sp.image}" alt="${sp.nameTh}" class="lot-card__img" />
            <div class="lot-card__badges">
              <span class="badge ${lot.listingType === 'pre_harvest' ? 'badge--ocean' : 'badge--green'}">
                ${lot.listingType === 'pre_harvest' ? 'ล่วงหน้าก่อนจับ' : 'พร้อมส่งทันที'}
              </span>
              ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์มยืนยันตัวตนแล้ว</span>` : ''}
            </div>
          </div>
          <div class="lot-card__body">
            <h3 class="lot-card__title">${sp.nameTh} • ไซซ์ ${lot.sizeLabel}</h3>
            <div class="text-sm text-muted" style="display:flex; align-items:center; gap:5px;">
              ${icon('map-pin', 14)} <span>${lot.farmerName} (จ.${provName})</span>
            </div>
            <div class="text-xs text-muted" style="display:flex; gap:10px; flex-wrap:wrap; margin-top:4px;">
              <span>คงเหลือ <strong style="color:var(--ink-primary);">${availKg.toLocaleString()}</strong> / ${lot.estimatedVolumeKg.toLocaleString()} กก.</span>
              <span>ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.</span>
              <span>รอบจับ ${lot.harvestDateStart}</span>
            </div>
            <div class="lot-card__price-row">
              <div>
                <div class="text-xs text-muted">ราคาหน้าฟาร์ม</div>
                <div class="lot-card__price">${lot.farmPricePerKg.toLocaleString()} <span class="text-xs">บ./กก.</span></div>
              </div>
              <div style="text-align:right;">
                <div class="text-xs text-muted">ต้นทุนถึงมือประมาณ (กทม.)</div>
                <strong class="text-sm text-ocean">${est.landedCostLow.toFixed(0)}–${est.landedCostHigh.toFixed(0)} บ./กก.</strong>
              </div>
            </div>
            <div class="lot-card__actions" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <button type="button" class="btn btn--outline btn--sm" data-action="public-calc-lot" data-lot-id="${lot.id}">
                ${icon('calculator', 14)} <span>คำนวณต้นทุน</span>
              </button>
              <button type="button" class="btn btn--coral btn--sm" data-action="open-auth" data-auth-tab="login">
                ${icon('send', 14)} <span>ขอใบเสนอราคา</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <section class="market-banner" style="background:linear-gradient(125deg, #0F172A 0%, #0F4C81 60%, #0284C7 100%); color:#FFF; border-radius:var(--radius-lg); padding:28px; margin-bottom:20px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:18px;">
        <div style="max-width:680px;">
          <div style="display:inline-flex; align-items:center; gap:6px; font-size:0.78rem; font-weight:700; background:rgba(255,255,255,0.14); padding:5px 12px; border-radius:999px; margin-bottom:10px;">
            ${icon('waves', 14)} <span>ตลาดกลางซื้อขายกุ้งสดจากฟาร์มโดยตรง • ไม่มีตะกร้าสินค้า ไม่เก็บเงินผ่านเว็บ</span>
          </div>
          <h1 style="margin:0 0 8px; font-size:clamp(1.45rem, 2.8vw, 2.05rem); line-height:1.25;">ค้นหาล็อตกุ้งสดจากฟาร์ม เทียบต้นทุนถึงมือก่อนตัดสินใจ</h1>
          <p style="margin:0; opacity:0.9; font-size:0.94rem;">เลือกดูล็อตกุ้งพร้อมส่งและล่วงหน้าก่อนจับ คำนวณค่าจับ-น้ำแข็ง-รถห้องเย็นครบในที่เดียว แล้วส่งคำขอใบเสนอราคาตรงถึงฟาร์ม</p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn btn--coral" data-action="open-auth" data-auth-tab="register">
            ${icon('user-plus', 16)} <span>สมัครสมาชิกฟรี</span>
          </button>
          <button type="button" class="btn btn--glass" data-action="public-tab" data-tab="public_calculator">
            ${icon('calculator', 16)} <span>คำนวณต้นทุนถึงมือ</span>
          </button>
        </div>
      </div>
    </section>

    <div class="card" style="margin-bottom:20px;">
      <div class="filter-bar" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px;">
        <input id="pubFilterSearch" class="input" type="search" placeholder="ค้นหาฟาร์ม ไซซ์ บ่อเลี้ยง..." value="${search}" />
        <select id="pubFilterSpecies" class="input">
          <option value="all">ทุกชนิดกุ้ง (${SHRIMP_SPECIES.length} ชนิด)</option>
          ${speciesOptions}
        </select>
        <select id="pubFilterProvince" class="input">
          <option value="all">ทุกจังหวัด</option>
          ${provinceOptions}
        </select>
        <select id="pubFilterType" class="input">
          <option value="all" ${listingType === 'all' ? 'selected' : ''}>ทั้งล่วงหน้า & พร้อมส่ง</option>
          <option value="pre_harvest" ${listingType === 'pre_harvest' ? 'selected' : ''}>เปิดจองล่วงหน้าก่อนจับ</option>
          <option value="ready_stock" ${listingType === 'ready_stock' ? 'selected' : ''}>กุ้งสดพร้อมส่งทันที</option>
        </select>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:8px;">
      <h2 class="section-title" style="margin:0;">ล็อตกุ้งที่เปิดขายอยู่ในตลาด (${lots.length} ล็อต)</h2>
      <span class="text-xs text-muted">อัปเดตข้อมูลแบบ Real-time จากฟาร์มสมาชิก</span>
    </div>

    ${lots.length
      ? `<div class="lot-grid">${cardsHtml}</div>`
      : `<div class="card text-center" style="padding:36px;"><p class="text-muted">ไม่พบล็อตกุ้งตามเงื่อนไขที่ค้นหา กรุณาลองเปลี่ยนตัวกรอง</p></div>`}
  `;
}

/**
 * แสดงแท็บ 3: ทีมคนงานจับ-คัด-แพ็ก (รายชื่อทีม พื้นที่อำเภอ เรทราคา และปฏิทินวันว่าง)
 */
function renderPublicCrewsTab(state) {
  const cards = state.crews
    .map((c) => {
      const prov = getProvinceName(state, c.provinceId);
      const datesHtml = (c.availableDates || [])
        .map((d) => `<span class="badge badge--ocean">${icon('calendar', 12)} ${d}</span>`)
        .join('');
      const skillsHtml = (c.skills || []).map((s) => `<span class="badge badge--slate">${s}</span>`).join('');
      return `
        <article class="card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:10px;">
            <div>
              <h3 style="margin:0 0 4px; font-size:1.05rem;">${c.teamName}</h3>
              <div class="text-xs text-muted">${c.leaderName} • สมาชิก ${c.headcount} คน • จ.${prov}</div>
            </div>
            <span class="badge badge--green">${icon('star', 12)} ${c.ratingAvg} (${c.reviewCount} รีวิว)</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">${skillsHtml}</div>
          <div class="text-sm" style="margin-bottom:6px;"><strong>พื้นที่อำเภอรับงาน:</strong> ${(c.districts || []).join(', ')}</div>
          <div class="text-sm" style="margin-bottom:6px;"><strong>อัตราค่าบริการ:</strong> <span class="text-ocean" style="font-weight:700;">${c.rateLabel}</span></div>
          <div class="text-xs text-muted" style="margin-bottom:12px;">อุปกรณ์: ${c.equipment}</div>
          <div style="margin-bottom:14px;">
            <div class="text-xs text-muted" style="margin-bottom:6px;">ปฏิทินวันว่างที่เปิดรับจอง:</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">${datesHtml || '<span class="text-xs text-muted">ติดต่อสอบถามคิว</span>'}</div>
          </div>
          <button type="button" class="btn btn--ocean btn--sm btn--block" data-action="open-auth" data-auth-tab="login">
            ${icon('calendar', 14)} <span>เข้าสู่ระบบฟาร์มเพื่อจองทีมนี้</span>
          </button>
        </article>
      `;
    })
    .join('');

  return `
    <div style="margin-bottom:18px;">
      <h2 class="section-title" style="margin:0 0 4px;">ทีมคนงานจับ-คัดไซซ์-แพ็กน้ำแข็ง</h2>
      <p class="text-sm text-muted" style="margin:0;">ดูรายชื่อทีมคนงานในพื้นที่ พื้นที่อำเภอที่รับงาน เรทค่าบริการ และปฏิทินวันว่างเพื่อลดความเสี่ยงคิวชนวันจับจริง</p>
    </div>
    <div class="grid-2">${cards}</div>
  `;
}

/**
 * แสดงแท็บ 4: ขนส่งห้องเย็น (เปรียบเทียบวิธีขนส่งและรายชื่อผู้ให้บริการ)
 */
function renderPublicTransportTab(state) {
  const rates = state.costRates.transport;
  const providersHtml = state.transporters
    .map(
      (t) => `
      <article class="card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:8px;">
          <div>
            <h3 style="margin:0 0 4px; font-size:1.05rem;">${t.companyName}</h3>
            <div class="text-xs text-muted">${t.vehicleType}</div>
          </div>
          <span class="badge badge--green">${icon('star', 12)} ${t.ratingAvg} (${t.reviewCount})</span>
        </div>
        <div class="text-sm" style="margin-bottom:6px;"><strong>เส้นทางให้บริการ:</strong> ${(t.routes || []).join(' • ')}</div>
        <div class="text-sm" style="margin-bottom:6px;"><strong>ความจุสูงสุด:</strong> ${t.capacityKg.toLocaleString()} กก./เที่ยว</div>
        <div class="text-sm" style="margin-bottom:12px;"><strong>อัตราเริ่มต้นโดยประมาณ:</strong> <span class="text-ocean" style="font-weight:700;">${t.baseRatePerTrip.toLocaleString()} บาท/เที่ยว</span></div>
        <button type="button" class="btn btn--outline btn--sm btn--block" data-action="open-auth" data-auth-tab="login">
          ${icon('truck', 14)} <span>เข้าสู่ระบบเพื่อขอใบเสนอราคาขนส่งจริง</span>
        </button>
      </article>`
    )
    .join('');

  return `
    <div style="margin-bottom:18px;">
      <h2 class="section-title" style="margin:0 0 4px;">เปรียบเทียบขนส่งห้องเย็น & ผู้ให้บริการ Cold-Chain</h2>
      <p class="text-sm text-muted" style="margin:0;">เทียบต้นทุนระหว่างรถฟาร์ม รถห้องเย็นพันธมิตร และพัสดุแช่เย็น พร้อมเกณฑ์รักษาอุณหภูมิ 2–8°C</p>
    </div>

    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card">
        <div class="badge badge--slate" style="margin-bottom:8px;">ทางเลือกที่ 1</div>
        <h3 style="margin:0 0 6px;">รถกระบะฟาร์มส่งเอง</h3>
        <div class="text-sm text-muted">เหมาะกับระยะใกล้และปริมาณ 100–500 กก. ใช้น้ำแข็งบด/โม่ในลังโฟม ฟาร์มกำหนดค่าขนส่งเองตามจริง</div>
      </div>
      <div class="card">
        <div class="badge badge--ocean" style="margin-bottom:8px;">ทางเลือกที่ 2 (แนะนำสำหรับล็อตใหญ่)</div>
        <h3 style="margin:0 0 6px;">รถห้องเย็นพันธมิตร (2–4°C)</h3>
        <div class="text-sm text-muted">เรทอ้างอิงตะวันออก→กทม. <strong>${rates.coldTruckEastToBkkLow.toLocaleString()}–${rates.coldTruckEastToBkkHigh.toLocaleString()} บ./เที่ยว</strong> (ความจุ ~${rates.coldTruckCapacityKg.toLocaleString()} กก.)</div>
      </div>
      <div class="card">
        <div class="badge badge--green" style="margin-bottom:8px;">ทางเลือกที่ 3 (ส่งทั่วประเทศ)</div>
        <h3 style="margin:0 0 6px;">พัสดุแช่เย็น (Chilled Parcel)</h3>
        <div class="text-sm text-muted">เรทอ้างอิง <strong>${rates.chilledParcelPerBoxLow}–${rates.chilledParcelPerBoxHigh} บ./กล่อง</strong> เหมาะสำหรับร้านอาหารและคำสั่งซื้อ 20–200 กก.</div>
      </div>
    </div>

    <h3 class="section-title" style="margin-bottom:12px;">ผู้ให้บริการขนส่งในเครือข่าย (${state.transporters.length} ราย)</h3>
    <div class="grid-2">${providersHtml}</div>
  `;
}

/**
 * แสดงแท็บ 5: ราคากลาง & กราฟย้อนหลัง
 */
function renderPublicPricesTab(state) {
  const rowsHtml = state.referencePrices
    .map((r) => {
      const sp = getSpecies(r.speciesId);
      const prev = r.history && r.history.length >= 2 ? r.history[r.history.length - 2] : r.refPricePerKg;
      const diff = r.refPricePerKg - prev;
      const diffBadge =
        diff > 0
          ? `<span class="badge badge--green">+${diff} บ.</span>`
          : diff < 0
          ? `<span class="badge badge--coral">${diff} บ.</span>`
          : `<span class="badge badge--slate">คงที่</span>`;
      return `
        <tr>
          <td><strong>${sp.nameTh}</strong></td>
          <td>${r.sizeLabel}</td>
          <td><strong class="text-ocean">${r.refPricePerKg.toLocaleString()} บ./กก.</strong></td>
          <td>${diffBadge}</td>
          <td class="text-muted">${r.source}</td>
          <td class="text-muted">${r.date}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div style="margin-bottom:18px;">
      <h2 class="section-title" style="margin:0 0 4px;">ราคากลางอ้างอิง & แนวโน้มย้อนหลัง</h2>
      <p class="text-sm text-muted" style="margin:0;">ข้อมูลราคากุ้งอ้างอิงจากกรมการค้าภายใน กระทรวงพาณิชย์ และตลาดทะเลไทย เพื่อใช้เทียบกับราคาหน้าฟาร์มก่อนเจรจา</p>
    </div>

    ${renderReferencePriceSvgChart(state.referencePrices)}

    <div class="card">
      <h3 class="section-title" style="margin-bottom:12px;">ตารางราคากลางล่าสุดแยกตามชนิดและไซซ์</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>ชนิดกุ้ง</th>
              <th>ขนาด (ไซซ์)</th>
              <th>ราคากลางอ้างอิง</th>
              <th>เทียบสัปดาห์ก่อน</th>
              <th>แหล่งข้อมูลอ้างอิง</th>
              <th>วันที่อัปเดต</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * เรนเดอร์หน้าเว็บสาธารณะทั้งหมดพร้อม Top Navbar 5 เมนู และ Footer ที่มีลิงก์ Admin Portal ซ่อนอยู่มุมล่าง
 */
export function renderLandingPage(state, activeTab = 'public_market', filters = {}, calcState = {}) {
  const currentTab = PUBLIC_TABS.some((t) => t.id === activeTab) ? activeTab : 'public_market';

  const navButtonsHtml = PUBLIC_TABS.map(
    (t) => `
      <button type="button" class="pub-nav-btn ${t.id === currentTab ? 'is-active' : ''}" data-action="public-tab" data-tab="${t.id}">
        ${icon(t.icon, 15)} <span>${t.label}</span>
      </button>`
  ).join('');

  let tabContentHtml = '';
  if (currentTab === 'public_market') {
    tabContentHtml = renderPublicMarketTab(state, filters);
  } else if (currentTab === 'public_calculator') {
    tabContentHtml = renderCalculatorView(state, null, calcState);
  } else if (currentTab === 'public_crews') {
    tabContentHtml = renderPublicCrewsTab(state);
  } else if (currentTab === 'public_transport') {
    tabContentHtml = renderPublicTransportTab(state);
  } else if (currentTab === 'public_prices') {
    tabContentHtml = renderPublicPricesTab(state);
  }

  return `
    <div class="public-shell">
      <header class="public-header">
        <div class="public-header__inner">
          <a href="#market" class="brand-mark" data-action="public-tab" data-tab="public_market">
            <img src="assets/logo.svg" alt="ShrimpMarket" class="brand-mark__img" />
            <div>
              <div class="brand-mark__name">ShrimpMarket</div>
              <div class="brand-mark__tag">ตลาดกลางซื้อขายกุ้งสดออนไลน์</div>
            </div>
          </a>

          <nav class="public-nav-tabs" aria-label="เมนูตลาดกลาง">
            ${navButtonsHtml}
          </nav>

          <div class="public-header__actions">
            <button type="button" class="btn btn--outline btn--sm" data-action="open-auth" data-auth-tab="login">
              ${icon('log-in', 15)} <span>เข้าสู่ระบบ</span>
            </button>
            <button type="button" class="btn btn--coral btn--sm" data-action="open-auth" data-auth-tab="register">
              ${icon('user-plus', 15)} <span>สมัครสมาชิก</span>
            </button>
          </div>
        </div>
      </header>

      <main class="public-main">
        <div class="public-container">
          ${tabContentHtml}
        </div>
      </main>

      <footer class="public-footer">
        <div class="public-container" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div class="text-xs text-muted">
            © 2026 ShrimpMarket • แพลตฟอร์มตลาดกลางวางแผนซื้อขายกุ้งสดจากฟาร์มโดยตรง (ไม่มีตะกร้าสินค้าและการตัดเงินออนไลน์)
          </div>
          <div style="display:flex; align-items:center; gap:16px;">
            <a href="#/admin-login" class="text-xs text-muted" style="text-decoration:none; opacity:0.65;" data-action="open-admin-login">
              Admin Portal
            </a>
          </div>
        </div>
      </footer>
    </div>
  `;
}
