/**
 * ShrimpMarket — หน้าแรกตลาดกลางซื้อขายกุ้งสดจากฟาร์ม (Public Storefront)
 *
 * องค์ประกอบหลัก:
 * 1. Top Navigation Bar: โลโก้ + ช่องค้นหาขนาดใหญ่ + ปุ่มสมัครงานทีมจับ-คัด-แพ็ก + ปุ่มเข้าสู่ระบบ/สมัครสมาชิก + แถบหมวดหมู่กุ้ง
 * 2. Hero Motion Showcase: แบนเนอร์ภาพเคลื่อนไหว Smooth Ken Burns แสดงฟาร์มกุ้งและบ่อเลี้ยงมาตรฐาน
 * 3. Storefront 2 คอลัมน์:
 *    - แถบตัวกรองด้านซ้าย (Filter Sidebar): จังหวัดนำร่อง 3 จังหวัด, ชนิดกุ้ง, ไซซ์ (ตัว/กก.), ประเภทขนส่ง (แช่เย็น/แช่แข็ง), สถานะ, ฟาร์ม Verified
 *    - การ์ดสินค้าด้านขวา (3 คอลัมน์): ข้อมูลความน่าเชื่อถือฟาร์มครบ (ชื่อฟาร์ม, อำเภอ-จังหวัด, ปิดแล้ว X ดีล, คะแนนรีวิว X/5, กำลังการผลิต X กก./เดือน, ประเภทขนส่ง แช่เย็น/แช่แข็ง)
 * 4. ตารางและกราฟราคากลางรายวัน & ย้อนหลัง จาก src/data/mocPrices.js (อ้างอิง mex.moc.go.th ค้าปลีกและค้าส่ง)
 * 5. ช่องทางสมัครงานทีมจับ-คัด-แพ็ก + แจ้งชัดว่าไม่มีระบบตัดบัตร/ชำระเงินออนไลน์ในเว็บ (ใช้ LINE OA / โทรศัพท์)
 * 6. ห้ามใช้ Emoji เด็ดขาด (Vector SVG Icons เท่านั้น)
 */

import { icon } from './icons.js';
import { renderProvinceCombobox } from './provinceCombobox.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { getLots } from '../services/db.js';
import { SHRIMP_SPECIES } from '../data/seed.js';
import { MOC_SOURCES, DEFAULT_LIVE_WHITELEG_PRICES, queryHistoricalPrices } from '../data/mocPrices.js';
import { formatBangkokTime } from '../core/datetime.js';

export const PILOT_PROVINCE_IDS = Object.freeze(['chachoengsao', 'chonburi', 'rayong']);

export const SIZE_FILTER_OPTIONS = Object.freeze([
  { id: 'all', label: 'ทุกขนาดไซซ์' },
  { id: '30', label: 'ไซซ์ใหญ่ (30–35 ตัว/กก.)', min: 25, max: 36 },
  { id: '40', label: 'ไซซ์กลาง-ใหญ่ (38–45 ตัว/กก.)', min: 37, max: 45 },
  { id: '50', label: 'ไซซ์มาตรฐาน (45–55 ตัว/กก.)', min: 45, max: 58 },
  { id: '60_70', label: 'ไซซ์เล็ก (60–80 ตัว/กก.)', min: 59, max: 85 },
  { id: '15_25', label: 'กุ้งแม่น้ำ / กุลาดำ (12–25 ตัว/กก.)', min: 10, max: 25 },
]);

export const HERO_MOTION_SLIDES = Object.freeze([
  {
    image: 'assets/hero-shrimp-pond.png',
    eyebrow: 'ตลาดกลางซื้อขายกุ้งสดจากฟาร์มโดยตรง',
    title: 'สั่งจองกุ้งสดตรงจากฟาร์ม 3 จังหวัดนำร่อง สเปกไซซ์ชัดเจน ราคาขายโปร่งใส',
    subtitle: 'เชื่อมต่อร้านอาหาร โรงแรม และผู้ซื้อตรงถึงฟาร์มมาตรฐานในฉะเชิงเทรา ชลบุรี และสมุทรสาคร คัดไซซ์สดใหม่จากบ่อ',
  },
  {
    image: 'assets/hero-sea-farm.png',
    eyebrow: 'เลือกได้หลายฟาร์ม ครบทุกชนิดและขนาดไซซ์',
    title: 'กุ้งขาวแวนนาไม กุ้งก้ามกราม กุ้งกุลาดำ และกุ้งมังกร พร้อมส่งและจองล่วงหน้า',
    subtitle: 'แสดงข้อมูลความน่าเชื่อถือฟาร์ม อำเภอ-จังหวัด จำนวนดีลสำเร็จ คะแนนรีวิว และกำลังการผลิตต่อเดือนชัดเจน',
  },
  {
    image: 'assets/hero-shrimp-harvest.png',
    eyebrow: 'วางแผนจับ คัดไซซ์ และขนส่งห้องเย็นในระบบเดียว',
    title: 'รองรับทั้งขนส่งแช่เย็น 2–8°C และแช่แข็ง -18°C ทั่วประเทศ',
    subtitle: 'เปรียบเทียบราคากลางกระทรวงพาณิชย์ คำนวณต้นทุนถึงมือ และติดต่อฟาร์มตรงผ่าน LINE OA / โทรศัพท์ (ไม่มีตัดบัตรออนไลน์)',
  },
]);

/**
 * สร้างเส้นโค้งมน (Smooth Cubic Bézier Curve — Tension 0.4) สำหรับกราฟ SVG
 */
function buildSmoothCurvePath(coords, tension = 0.4) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i - 1] || coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] || p2;
    const cp1x = p1.x + ((p2.x - p0.x) / 6) * (tension * 2.5);
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * (tension * 2.5);
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * (tension * 2.5);
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * (tension * 2.5);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function formatThaiMocDate(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== 'string') return '-';
  const parts = isoDateStr.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDateStr;
  const yearBe = Number(parts[0]) + 543;
  return `${parts[2]}/${parts[1]}/${yearBe}`;
}

function formatThaiMocTime(isoTimestamp) {
  return formatBangkokTime(isoTimestamp);
}

/**
 * เรนเดอร์ส่วนตารางและกราฟราคากลางรายวัน & ย้อนหลัง จาก src/data/mocPrices.js
 * อ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์ (mex.moc.go.th) ทั้งราคาค้าส่งและราคาค้าปลีก
 */
export function renderMocPricesSection(priceFilter = {}, liveMocState = null) {
  const speciesId = priceFilter.speciesId || 'whiteleg';
  const period = priceFilter.period || 'daily_7';
  const year = priceFilter.year || '2026';
  const mode = priceFilter.mode === 'retail' ? 'retail' : 'wholesale';

  const activeLive = liveMocState && Array.isArray(liveMocState.rows) && liveMocState.rows.length
    ? liveMocState
    : { ...DEFAULT_LIVE_WHITELEG_PRICES, historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows };
  const isRefreshing = Boolean(liveMocState?.loading);
  const priceDateThai = formatThaiMocDate(activeLive.priceDate);
  const updatedTimeThai = formatThaiMocTime(activeLive.updatedAt);
  const liveSourceLabel =
    activeLive.source === 'mex.moc.go.th' && !activeLive.isFallback
      ? 'mex.moc.go.th (สด)'
      : activeLive.fromSupabase || activeLive.source === 'supabase_cached'
      ? 'Supabase (public.moc_shrimp_prices)'
      : 'ข้อมูลอ้างอิงกรมการค้าภายใน';

  const { labels, displayLabels = labels, series } = queryHistoricalPrices({
    speciesId,
    period,
    year,
    livePrices: activeLive,
  });
  const modeLabel = mode === 'retail' ? 'ราคาค้าปลีก (Retail)' : 'ราคาค้าส่ง (Wholesale)';

  // คำนวณสเกลแกน Y เป็นจำนวนเต็มที่อ่านง่าย (เช่น 100, 120, 140, 160, 180, 200, 220)
  const allVals = [];
  for (const s of series) {
    for (const pt of s.points) {
      const v = mode === 'retail' ? pt.retail : pt.wholesale;
      if (Number.isFinite(v)) allVals.push(v);
    }
  }
  const rawMin = allVals.length ? Math.min(...allVals) : 120;
  const rawMax = allVals.length ? Math.max(...allVals) : 240;
  const rawSpan = Math.max(20, rawMax - rawMin);
  const tickStep = rawSpan > 260 ? 50 : rawSpan > 90 ? 20 : 10;
  const minVal = Math.max(0, Math.floor((rawMin - tickStep * 0.5) / tickStep) * tickStep);
  const maxVal = Math.ceil((rawMax + tickStep * 0.5) / tickStep) * tickStep;
  const span = Math.max(tickStep * 2, maxVal - minVal);

  const svgW = 760;
  const svgH = 290;
  const padL = 56;
  const padR = 24;
  const padT = 22;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const baselineY = padT + plotH;

  const xFor = (idx) =>
    labels.length <= 1 ? padL + plotW / 2 : padL + (idx / (labels.length - 1)) * plotW;
  const yFor = (val) => padT + plotH - ((val - minVal) / span) * plotH;

  // เส้นตารางแนวนอนเป็นจำนวนเต็มที่อ่านง่าย (step 10 / 20 / 50)
  const tickValues = [];
  for (let v = minVal; v <= maxVal; v += tickStep) {
    tickValues.push(v);
  }
  const yTicks = tickValues
    .map((val, idx) => {
      const y = yFor(val);
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="${idx === 0 ? '0' : '4 4'}" />
        <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="600" fill="#64748B">${val.toLocaleString()}</text>
      `;
    })
    .join('');

  const xLabels = displayLabels
    .map((lbl, idx) => {
      if (displayLabels.length > 10 && idx % 2 !== 0 && idx !== displayLabels.length - 1) return '';
      return `<text x="${xFor(idx).toFixed(1)}" y="${svgH - 14}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#64748B">${lbl}</text>`;
    })
    .join('');

  const gradientsDef = series
    .map(
      (s, sIdx) => `
      <linearGradient id="mocAreaGrad_${sIdx}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${s.color}" stop-opacity="0.22" />
        <stop offset="85%" stop-color="${s.color}" stop-opacity="0.03" />
        <stop offset="100%" stop-color="${s.color}" stop-opacity="0.0" />
      </linearGradient>`
    )
    .join('');

  const curvesHtml = series
    .map((s, sIdx) => {
      const coords = s.points
        .map((pt, idx) => {
          const val = mode === 'retail' ? pt.retail : pt.wholesale;
          if (!Number.isFinite(val)) return null;
          return {
            x: xFor(idx),
            y: yFor(val),
            val,
            wholesale: pt.wholesale,
            retail: pt.retail,
            changeW: pt.wholesaleChangePct,
            changeR: pt.retailChangePct,
            dateLabel: pt.displayLabel || pt.label,
            idx,
          };
        })
        .filter(Boolean);
      if (!coords.length) return '';

      // เชื่อมต่อเส้นข้ามจุดที่ไม่มีข้อมูล (connectNulls / spanGaps = true)
      const isSinglePoint = coords.length === 1;
      const linePath = coords.length > 1 ? buildSmoothCurvePath(coords, 0.4) : '';
      const areaPath =
        coords.length > 1
          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
          : '';
      // กรณีมีข้อมูลเพียง 1 วัน: วาดเส้นอ้างอิงแนวนอนพร้อมป้ายราคาข้างจุดให้เห็นชัดเจน
      const singleRefLine = isSinglePoint
        ? `
          <line x1="${padL}" y1="${coords[0].y.toFixed(1)}" x2="${svgW - padR}" y2="${coords[0].y.toFixed(1)}" stroke="${s.color}" stroke-width="1.8" stroke-dasharray="6 4" stroke-opacity="0.72" />
          <text x="${(coords[0].x + 12).toFixed(1)}" y="${(coords[0].y - 8).toFixed(1)}" font-size="11" font-weight="700" fill="${s.color}">${s.sizeLabel}: ${coords[0].val.toLocaleString()} บ.</text>
        `
        : '';

      const dots = coords
        .map((c) => {
          const changeVal = mode === 'retail' ? c.changeR : c.changeW;
          const changeAttr = changeVal === null || changeVal === undefined ? '' : String(changeVal);
          return `
            <g class="moc-chart-point"
              data-chart-point="1"
              data-date="${c.dateLabel}"
              data-series="${s.speciesName} (${s.sizeLabel})"
              data-color="${s.color}"
              data-wholesale="${c.wholesale ?? ''}"
              data-retail="${c.retail ?? ''}"
              data-change="${changeAttr}"
              data-x="${c.x.toFixed(1)}"
              data-y="${c.y.toFixed(1)}"
              tabindex="0"
              role="button"
              aria-label="${c.dateLabel} ${s.sizeLabel} ค้าส่ง ${c.wholesale} ค้าปลีก ${c.retail} บาท">
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent" />
              <circle class="moc-chart-dot" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSinglePoint ? 6 : 4}" fill="${s.color}" stroke="#FFFFFF" stroke-width="2" />
            </g>`;
        })
        .join('');

      return `
        ${areaPath ? `<path d="${areaPath}" fill="url(#mocAreaGrad_${sIdx})" />` : ''}
        ${linePath ? `<path d="${linePath}" fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" data-connect-nulls="true" />` : ''}
        ${singleRefLine}
        ${dots}
      `;
    })
    .join('');

  const legendHtml = series
    .map(
      (s) => `
      <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.8rem; color:var(--ink-secondary); background:var(--surface-soft, #F8FAFC); padding:4px 10px; border-radius:999px; border:1px solid var(--border-subtle, #E2E8F0);">
        <span style="width:10px; height:10px; border-radius:50%; background:${s.color}; display:inline-block;"></span>
        <span>${s.speciesName} (${s.sizeLabel})</span>
      </span>`
    )
    .join('');

  const tableRowsHtml = series
    .map((s) => {
      const valsW = s.points.map((p) => p.wholesale).filter(Number.isFinite);
      const valsR = s.points.map((p) => p.retail).filter(Number.isFinite);
      const minW = valsW.length ? Math.min(...valsW) : 0;
      const maxW = valsW.length ? Math.max(...valsW) : 0;
      const minR = valsR.length ? Math.min(...valsR) : 0;
      const maxR = valsR.length ? Math.max(...valsR) : 0;
      const liveWholesaleRange =
        s.isLiveToday && Number.isFinite(s.latestWholesaleMin) && Number.isFinite(s.latestWholesaleMax)
          ? `<div class="text-xs text-muted">ช่วงวันนี้ ${s.latestWholesaleMin.toLocaleString()}–${s.latestWholesaleMax.toLocaleString()} บ.</div>`
          : '';
      const liveRetailRange =
        s.isLiveToday && Number.isFinite(s.latestRetailMin) && Number.isFinite(s.latestRetailMax)
          ? `<div class="text-xs text-muted">ช่วงวันนี้ ${s.latestRetailMin.toLocaleString()}–${s.latestRetailMax.toLocaleString()} บ.</div>`
          : '';
      return `
        <tr>
          <td>
            <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${s.color}; margin-right:6px;"></span>
            <strong>${s.speciesName}</strong> (${s.sizeLabel})
          </td>
          <td>
            <strong class="text-ocean">${Number(s.latestWholesale || 0).toLocaleString()} บ./กก.</strong>
            ${liveWholesaleRange}
          </td>
          <td>
            <strong style="color:var(--coral, #EA580C);">${Number(s.latestRetail || 0).toLocaleString()} บ./กก.</strong>
            ${liveRetailRange}
          </td>
          <td class="text-sm text-muted">${minW.toLocaleString()} – ${maxW.toLocaleString()} บ.</td>
          <td class="text-sm text-muted">${minR.toLocaleString()} – ${maxR.toLocaleString()} บ.</td>
        </tr>
      `;
    })
    .join('');

  return `
    <section id="moc-reference-prices" style="margin-top:36px;" aria-label="ตารางและกราฟราคากลางกระทรวงพาณิชย์">
      <div class="section-head">
        <div>
          <h2 class="section-title" style="display:flex; align-items:center; gap:8px;">
            ${icon('trending-up', 22)} <span>ราคากลางกุ้งรายวันและย้อนหลัง (กรมการค้าภายใน กระทรวงพาณิชย์)</span>
          </h2>
          <p class="section-sub">
            เปรียบเทียบแนวโน้มราคาสัตว์น้ำค้าส่งและค้าปลีกตามฤดูกาลตลาดกุ้งไทย ย้อนหลังปี 2024–2026 อ้างอิง <strong>mex.moc.go.th</strong>
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button
            type="button"
            id="refreshMocPricesBtn"
            class="btn btn--coral btn--sm"
            data-action="refresh-moc-prices"
            ${isRefreshing ? 'disabled' : ''}
          >
            ${icon('refresh-cw', 14)} <span>${isRefreshing ? 'กำลังอัปเดตราคา...' : 'อัปเดตราคาวันนี้'}</span>
          </button>
          <a href="${MOC_SOURCES.wholesale.url}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">
            ${icon('bar-chart', 14)} <span>อ้างอิงราคาค้าส่ง (MOC)</span>
          </a>
          <a href="${MOC_SOURCES.retail.url}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">
            ${icon('bar-chart', 14)} <span>อ้างอิงราคาค้าปลีก (MOC)</span>
          </a>
        </div>
      </div>

      <div class="surface-card card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px; padding:10px 12px; background:var(--surface-soft, #F8FAFC); border:1px solid var(--border-subtle, #E2E8F0); border-radius:10px;">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:8px; font-size:0.84rem;">
            <span class="badge badge--ocean">${icon('clock', 12)} ราคากุ้งขาวแวนนาไม 40–80 ตัว/กก. วันที่ ${priceDateThai}</span>
            <span class="badge ${activeLive.fromSupabase || !activeLive.isFallback ? 'badge--green' : 'badge--gray'}">แหล่งข้อมูล: ${liveSourceLabel}</span>
          </div>
          <div class="text-xs text-muted">
            ${updatedTimeThai ? `อัปเดตล่าสุด ${updatedTimeThai}` : 'ซิงก์อัตโนมัติทุกวัน 09:00 น. จาก mex.moc.go.th'}
          </div>
        </div>
        <div class="grid-4" style="margin-bottom:16px;">
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="priceSpeciesSelect">ชนิดกุ้ง</label>
            <select id="priceSpeciesSelect" class="form-control input">
              ${SHRIMP_SPECIES.map((sp) => `<option value="${sp.id}" ${speciesId === sp.id ? 'selected' : ''}>${sp.nameTh}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="pricePeriodSelect">ช่วงเวลาแสดงผล</label>
            <select id="pricePeriodSelect" class="form-control input">
              <option value="daily_7" ${period === 'daily_7' ? 'selected' : ''}>รายวัน (7 วันล่าสุด)</option>
              <option value="daily_30" ${period === 'daily_30' ? 'selected' : ''}>รายวัน (30 วันล่าสุด)</option>
              <option value="monthly" ${period === 'monthly' ? 'selected' : ''}>รายเดือน (12 เดือนล่าสุด)</option>
              <option value="quarterly" ${period === 'quarterly' ? 'selected' : ''}>รายไตรมาส (Q1–Q4)</option>
              <option value="yearly" ${period === 'yearly' ? 'selected' : ''}>รายปี (2024–2026)</option>
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="priceYearSelect">ปีอ้างอิง</label>
            <select id="priceYearSelect" class="form-control input">
              <option value="2026" ${String(year) === '2026' ? 'selected' : ''}>ปีปัจจุบัน (2026)</option>
              <option value="2025" ${String(year) === '2025' ? 'selected' : ''}>ปี 2025</option>
              <option value="2024" ${String(year) === '2024' ? 'selected' : ''}>ปี 2024</option>
              <option value="all" ${year === 'all' ? 'selected' : ''}>ทุกปี (2024–2026)</option>
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label" for="priceModeSelect">ประเภทกราฟราคา</label>
            <select id="priceModeSelect" class="form-control input">
              <option value="wholesale" ${mode === 'wholesale' ? 'selected' : ''}>ราคาค้าส่ง (Wholesale)</option>
              <option value="retail" ${mode === 'retail' ? 'selected' : ''}>ราคาค้าปลีก (Retail)</option>
            </select>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <div>
            <strong style="font-size:0.94rem;">กราฟแนวโน้ม${modeLabel} (บาท/กิโลกรัม)</strong>
            <span class="text-xs text-muted" style="margin-left:8px;">ชี้หรือแตะที่จุดบนกราฟเพื่อดูราคาค้าส่ง/ค้าปลีกและ % เปลี่ยนแปลง</span>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">${legendHtml}</div>
        </div>

        <div class="moc-chart-wrap" id="mocChartWrap">
          <svg id="mocPriceSvg" viewBox="0 0 ${svgW} ${svgH}" width="100%" style="min-width:480px; max-height:310px; display:block;" role="img" aria-label="กราฟราคากลางกุ้งย้อนหลัง">
            <defs>${gradientsDef}</defs>
            ${yTicks}
            ${xLabels}
            <line id="mocChartCrosshair" x1="0" y1="${padT}" x2="0" y2="${baselineY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 3" style="display:none; pointer-events:none;" />
            ${curvesHtml}
          </svg>
          <div id="mocChartTooltip" class="moc-chart-tooltip" hidden></div>
        </div>
        ${
          labels.length <= 1
            ? `<div id="mocSingleDayNotice" class="alert alert--info" style="margin:10px 0 14px; font-size:0.82rem; display:flex; align-items:center; gap:8px;">
                ${icon('clock', 15)}
                <span>ขณะนี้ตาราง <strong>moc_shrimp_prices</strong> มีข้อมูลราคาล่าสุดเพียง 1 วัน (วันที่ ${priceDateThai}) จึงแสดงจุดราคาพร้อมเส้นอ้างอิงแนวนอน ระบบจะสะสมข้อมูลรายวันอัตโนมัติและเชื่อมเส้นแนวโน้มต่อเนื่องทันทีเมื่อมีข้อมูลตั้งแต่ 2 วันขึ้นไป</span>
              </div>`
            : ''
        }

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>ชนิดกุ้ง / ขนาดไซซ์</th>
                <th>ราคากลางค้าส่งล่าสุด (${priceDateThai})</th>
                <th>ราคากลางค้าปลีกล่าสุด (${priceDateThai})</th>
                <th>ช่วงราคาค้าส่งย้อนหลัง (Min – Max)</th>
                <th>ช่วงราคาค้าปลีกย้อนหลัง (Min – Max)</th>
              </tr>
            </thead>
            <tbody>${tableRowsHtml}</tbody>
          </table>
        </div>

        <div class="text-xs text-muted" style="margin-top:10px;">
          แหล่งอ้างอิง: <a href="${MOC_SOURCES.wholesale.url}" target="_blank" rel="noopener noreferrer">${MOC_SOURCES.wholesale.label}</a> •
          <a href="${MOC_SOURCES.retail.url}" target="_blank" rel="noopener noreferrer">${MOC_SOURCES.retail.label}</a>
        </div>
      </div>
    </section>
  `;
}

/**
 * เรนเดอร์หน้าตลาดกลางสาธารณะก่อนเข้าสู่ระบบ
 */
export function renderLandingPage(state, uiState = {}) {
  const slideIdx = ((Number(uiState.heroSlideIdx || 0) % HERO_MOTION_SLIDES.length) + HERO_MOTION_SLIDES.length) % HERO_MOTION_SLIDES.length;
  const filters = uiState.publicFilters || {
    speciesId: 'all',
    provinceId: 'all',
    sizeBand: 'all',
    listingType: 'all',
    coldChainType: 'all',
    verifiedOnly: false,
    search: '',
  };

  // 1. Hero Motion Showcase
  const slidesHtml = HERO_MOTION_SLIDES.map(
    (s, i) => `
      <div class="hero-motion-slide ${i === slideIdx ? 'is-active' : ''}">
        <div class="hero-motion-bg" style="background-image: linear-gradient(120deg, rgba(15, 23, 42, 0.85) 0%, rgba(15, 76, 129, 0.64) 56%, rgba(15, 23, 42, 0.74) 100%), url('${s.image}');"></div>
        <div class="hero-motion-content">
          <div class="hero-eyebrow">${icon('waves', 14)} <span>${s.eyebrow}</span></div>
          <h1 class="hero-slide__title">${s.title}</h1>
          <p class="hero-slide__desc">${s.subtitle}</p>
          <div class="hero-slide__actions">
            <a href="#pilot-lots" class="btn btn--coral btn--lg">
              <span>เลือกดูล็อตกุ้งจากฟาร์ม</span> ${icon('arrow-right', 17)}
            </a>
            <button type="button" class="btn btn--glass btn--lg" data-action="open-auth" data-auth-tab="login">
              ${icon('log-in', 17)} <span>เข้าสู่ระบบ / สั่งจอง</span>
            </button>
            <button type="button" class="btn btn--glass btn--lg" data-action="open-worker-apply">
              ${icon('users', 17)} <span>สมัครงานทีมจับ-คัด-แพ็ก</span>
            </button>
          </div>
        </div>
      </div>`
  ).join('');

  const dotsHtml = HERO_MOTION_SLIDES.map(
    (_, i) =>
      `<button type="button" class="slider-dot ${i === slideIdx ? 'is-active' : ''}" data-action="hero-slide-to" data-slide="${i}" aria-label="ภาพที่ ${i + 1}"></button>`
  ).join('');

  // 2. กรองล็อตกุ้งเฉพาะ 3 จังหวัดนำร่อง (ฉะเชิงเทรา, ชลบุรี, สมุทรสาคร)
  const selectedSizeBand = SIZE_FILTER_OPTIONS.find((s) => s.id === filters.sizeBand);
  const pilotLots = getLots({
    speciesId: filters.speciesId || 'all',
    provinceId: filters.provinceId || 'all',
    search: filters.search || '',
  }).filter((lot) => {
    if (!PILOT_PROVINCE_IDS.includes(lot.provinceId)) return false;
    if (filters.listingType && filters.listingType !== 'all' && lot.listingType !== filters.listingType) return false;
    if (filters.coldChainType && filters.coldChainType !== 'all' && (lot.coldChainType || 'chilled') !== filters.coldChainType) return false;
    if (filters.verifiedOnly && !lot.farmerVerified) return false;
    if (selectedSizeBand && selectedSizeBand.id !== 'all') {
      const mid = (Number(lot.sizeMinPcs || 0) + Number(lot.sizeMaxPcs || 0)) / 2;
      if (mid < selectedSizeBand.min || mid > selectedSizeBand.max) return false;
    }
    return true;
  });

  // แถบหมวดหมู่ด้านบน (Top Category Strip)
  const categoryBarHtml = `
    <div class="ecom-cat-bar">
      <div class="public-container ecom-cat-bar__inner">
        <button type="button" class="ecom-cat-pill ${filters.speciesId === 'all' ? 'is-active' : ''}" data-action="pub-cat" data-species="all">
          ${icon('store', 14)} <span>ล็อตกุ้งทั้งหมด (${state.lots.filter((l) => PILOT_PROVINCE_IDS.includes(l.provinceId)).length})</span>
        </button>
        <button type="button" class="ecom-cat-pill ${filters.speciesId === 'whiteleg' ? 'is-active' : ''}" data-action="pub-cat" data-species="whiteleg">
          <span>กุ้งขาวแวนนาไม</span>
        </button>
        <button type="button" class="ecom-cat-pill ${filters.speciesId === 'river_prawn' ? 'is-active' : ''}" data-action="pub-cat" data-species="river_prawn">
          <span>กุ้งก้ามกราม</span>
        </button>
        <button type="button" class="ecom-cat-pill ${filters.speciesId === 'black_tiger' ? 'is-active' : ''}" data-action="pub-cat" data-species="black_tiger">
          <span>กุ้งกุลาดำ</span>
        </button>
        <button type="button" class="ecom-cat-pill ${filters.speciesId === 'lobster' ? 'is-active' : ''}" data-action="pub-cat" data-species="lobster">
          <span>กุ้งมังกร / ล็อบสเตอร์</span>
        </button>
        <a href="#moc-reference-prices" class="ecom-cat-pill" style="text-decoration:none;">
          ${icon('trending-up', 14)} <span>ราคากลาง ก.พาณิชย์</span>
        </a>
      </div>
    </div>
  `;

  // แถบตัวกรองด้านซ้าย (Filter Sidebar)
  const pilotProvinces = state.provinces.filter((p) => PILOT_PROVINCE_IDS.includes(p.id));
  const filterSidebarHtml = `
    <aside class="ecom-filter-sidebar" aria-label="ตัวกรองสินค้า">
      <div class="ecom-filter-card">
        <div class="ecom-filter-head">
          <strong style="display:flex; align-items:center; gap:6px;">${icon('search', 15)} ตัวกรองล็อตกุ้ง</strong>
          <button type="button" class="btn-link-reset" data-action="pub-reset-filters">ล้างค่า</button>
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">จังหวัดฟาร์ม (77 จังหวัด • นำร่อง 3 จังหวัด)</div>
          ${renderProvinceCombobox({
            id: 'pubFilterProvince',
            provinces: state.provinces,
            selectedId: filters.provinceId || 'all',
            includeAll: true,
            allLabel: 'ทุกจังหวัด',
            extraClass: 'prov-combobox--compact',
          })}
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">ชนิดกุ้ง</div>
          <select id="pubFilterSpecies" class="input">
            <option value="all">ทุกชนิดกุ้ง (4 ชนิด)</option>
            ${SHRIMP_SPECIES.map((sp) => `<option value="${sp.id}" ${filters.speciesId === sp.id ? 'selected' : ''}>${sp.nameTh}</option>`).join('')}
          </select>
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">ขนาดไซซ์ (ตัว/กก.)</div>
          <select id="pubFilterSizeBand" class="input">
            ${SIZE_FILTER_OPTIONS.map((sz) => `<option value="${sz.id}" ${filters.sizeBand === sz.id ? 'selected' : ''}>${sz.label}</option>`).join('')}
          </select>
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">ประเภทขนส่งห้องเย็น</div>
          <select id="pubFilterColdChain" class="input">
            <option value="all" ${(filters.coldChainType || 'all') === 'all' ? 'selected' : ''}>ทั้งแช่เย็นและแช่แข็ง</option>
            <option value="chilled" ${filters.coldChainType === 'chilled' ? 'selected' : ''}>แช่เย็น (2–8°C)</option>
            <option value="frozen" ${filters.coldChainType === 'frozen' ? 'selected' : ''}>แช่แข็ง (-18°C ส่งระยะไกล)</option>
          </select>
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">สถานะล็อต</div>
          <select id="pubFilterType" class="input">
            <option value="all" ${filters.listingType === 'all' ? 'selected' : ''}>พร้อมส่ง & จองล่วงหน้า</option>
            <option value="ready_stock" ${filters.listingType === 'ready_stock' ? 'selected' : ''}>พร้อมส่งทันที</option>
            <option value="pre_harvest" ${filters.listingType === 'pre_harvest' ? 'selected' : ''}>จองล่วงหน้าก่อนจับ</option>
          </select>
        </div>

        <div class="ecom-filter-group" style="border-bottom:none; padding-bottom:0; margin-bottom:0;">
          <label class="ecom-check-item">
            <input type="checkbox" id="pubFilterVerified" ${filters.verifiedOnly ? 'checked' : ''} />
            <span>เฉพาะฟาร์มยืนยันตัวตน (Verified)</span>
          </label>
        </div>
      </div>
    </aside>
  `;

  // การ์ดสินค้าด้านขวา (3 คอลัมน์ พร้อมข้อมูลความน่าเชื่อถือฟาร์มครบทุกมิติ)
  const productCardsHtml = pilotLots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const provName = lot.province || getProvinceName(state, lot.provinceId);
      const districtText = lot.district ? `อ.${lot.district} จ.${provName}` : `จ.${provName}`;
      const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
      const isFrozen = (lot.coldChainType || 'chilled') === 'frozen';
      const coldChainLabel = isFrozen ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C';
      const completedDeals = Number(lot.completedDealsCount ?? 0);
      const ratingAvg = Number(lot.ratingAvg ?? 4.8).toFixed(1);
      const monthlyCap = Number(lot.monthlyCapacityKg ?? 0);
      const harvestBadge =
        lot.listingType === 'ready_stock'
          ? 'พร้อมส่งทันที'
          : lot.daysUntilHarvest > 0
          ? `พร้อมจับใน ${lot.daysUntilHarvest} วัน`
          : 'เปิดจองรอบจับล่วงหน้า';

      return `
        <article class="ecom-product-card">
          <div class="ecom-product-card__media">
            <img src="${lot.shrimpImage || sp.image}" alt="${sp.nameTh} ${lot.sizeLabel}" class="ecom-product-card__img" />
            <div class="ecom-product-card__badges">
              ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์ม Verified</span>` : ''}
              <span class="badge ${lot.listingType === 'ready_stock' ? 'badge--ocean' : 'badge--warning'}">${harvestBadge}</span>
              <span class="badge ${isFrozen ? 'badge--ocean' : 'badge--green'}">${icon('thermometer', 12)} ${coldChainLabel}</span>
            </div>
          </div>

          <div class="ecom-product-card__body">
            <div class="ecom-product-card__spec-tag">${icon('map-pin', 12)} ${districtText} • ${lot.pondName}</div>
            <h3 class="ecom-product-card__title">${sp.nameTh} คัดไซซ์ ${lot.sizeLabel} — ${lot.farmerName}</h3>
            <div style="display:flex; flex-wrap:wrap; gap:6px; margin:6px 0; font-size:0.76rem; color:var(--ink-secondary);">
              <span class="badge badge--gray">${icon('star', 11)} ${ratingAvg}/5</span>
              <span class="badge badge--gray">${icon('check-circle', 11)} ปิดแล้ว ${completedDeals} ดีล</span>
              <span class="badge badge--gray">${icon('package', 11)} กำลังการผลิต ${monthlyCap.toLocaleString()} กก./เดือน</span>
            </div>
            <div class="ecom-product-card__stock">
              คงเหลือ <strong>${availKg.toLocaleString()} กก.</strong> | ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.
            </div>
            <div class="ecom-product-card__price-block">
              <div class="text-xs text-muted">
                ราคาขายส่งหน้าฟาร์ม ${lot.priceCode ? `(โค้ด ${lot.priceCode})` : ''}
              </div>
              <div class="ecom-product-card__price">${Number(lot.wholesalePricePerKg || lot.farmPricePerKg || 0).toLocaleString()} <span>บาท/กก.</span></div>
              ${
                lot.retailPricePerKg
                  ? `<div class="text-xs" style="color:var(--coral, #EA580C); font-weight:700; margin-top:2px;">ราคาขายปลีกอ้างอิง: ${Number(lot.retailPricePerKg).toLocaleString()} บาท/กก.</div>`
                  : ''
              }
              <div class="ecom-product-card__price-note">ติดต่อฟาร์มผ่าน LINE OA / โทรศัพท์ (ไม่มีตัดบัตรออนไลน์)</div>
            </div>
            <div class="ecom-card-actions">
              <button type="button" class="btn btn--orange btn--sm ecom-card-actions__btn" data-action="order-now" data-lot-id="${lot.id}">
                ${icon('package', 14)} <span>Buy Now — สั่งซื้อเลย</span>
              </button>
              <button type="button" class="btn btn--outline-ocean btn--sm ecom-card-actions__btn" data-action="request-rfq" data-lot-id="${lot.id}">
                ${icon('file-text', 14)} <span>ขอใบเสนอราคา</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <div class="public-shell">
      <header class="public-header ecom-header">
        <div class="public-header__inner ecom-header__top">
          <a href="#top" class="brand-mark">
            <img src="assets/logo.svg" alt="ShrimpMarket" class="brand-mark__img" />
            <div>
              <div class="brand-mark__name">ShrimpMarket</div>
              <div class="brand-mark__tag">ตลาดกลางซื้อขายกุ้งสดจากฟาร์ม</div>
            </div>
          </a>

          <div class="ecom-search-box" role="search">
            <span class="ecom-search-icon">${icon('search', 17)}</span>
            <input
              id="pubFilterSearch"
              class="ecom-search-input"
              type="search"
              placeholder="ค้นหากุ้งขาว, กุ้งก้ามกราม, ไซซ์ตัว/กก. หรืออำเภอ/จังหวัดฟาร์ม..."
              value="${filters.search || ''}"
            />
          </div>

          <div class="public-header__actions">
            <button type="button" class="btn btn--outline btn--sm" data-action="open-worker-apply">
              ${icon('users', 15)} <span>สมัครงานทีมจับ-คัด-แพ็ก</span>
            </button>
            <button type="button" class="btn btn--outline btn--sm" data-action="open-auth" data-auth-tab="login">
              ${icon('log-in', 15)} <span>เข้าสู่ระบบ</span>
            </button>
            <button type="button" class="btn btn--coral btn--sm" data-action="open-auth" data-auth-tab="register">
              ${icon('user-plus', 15)} <span>สมัครสมาชิก</span>
            </button>
          </div>
        </div>
        ${categoryBarHtml}
      </header>

      <main class="public-main" id="top">
        <div class="public-container">
          <!-- HERO MOTION SHOWCASE -->
          <section class="hero-motion-wrap" aria-label="แบนเนอร์ตลาดกลางกุ้งสด">
            ${slidesHtml}
            <div class="hero-motion-dots">${dotsHtml}</div>
          </section>

          <!-- STOREFRONT GRID: LEFT FILTER SIDEBAR + RIGHT 3-COLUMN PRODUCT CARDS -->
          <section id="pilot-lots" style="margin-top:32px;">
            <div class="section-head">
              <div>
                <h2 class="section-title">ล็อตกุ้งขาวแวนนาไมจาก 3 ฟาร์มนำร่อง ครบไซซ์ 40–80 ตัว/กก. (${pilotLots.length} รายการ)</h2>
                <p class="section-sub">3 จังหวัดนำร่อง: ฉะเชิงเทรา • ชลบุรี • ระยอง (1 จังหวัดต่อฟาร์ม) — แยกราคาขายส่ง/ขายปลีกตามโค้ด พร้อมข้อมูลความน่าเชื่อถือฟาร์มและประเภทขนส่งครบถ้วน</p>
              </div>
              <span class="badge badge--ocean">${icon('shield-check', 13)} ซื้อขายตรงจากฟาร์ม • ไม่มีตัดบัตรออนไลน์ (ใช้ LINE OA / โทรศัพท์)</span>
            </div>

            <div class="ecom-store-layout">
              ${filterSidebarHtml}
              <div class="ecom-store-main">
                ${
                  pilotLots.length
                    ? `<div class="ecom-product-grid">${productCardsHtml}</div>`
                    : `<div class="card text-center" style="padding:44px;">
                        <p class="text-muted" style="margin:0 0 12px;">ไม่พบล็อตกุ้งที่ตรงกับตัวกรองที่เลือก</p>
                        <button type="button" class="btn btn--outline btn--sm" data-action="pub-reset-filters">แสดงล็อตกุ้งทั้งหมด</button>
                      </div>`
                }
              </div>
            </div>
          </section>

          <!-- ตารางและกราฟราคากลางกระทรวงพาณิชย์ (mex.moc.go.th) -->
          ${renderMocPricesSection(uiState.priceFilter, uiState.liveMocPrices)}

          <!-- ช่องทางสมัครงานทีมคนงานจับ-คัด-แพ็ก -->
          <section id="worker-apply-banner" style="margin-top:32px;">
            <div class="surface-card card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
              <div>
                <div class="badge badge--ocean" style="margin-bottom:8px;">${icon('users', 13)} เปิดรับสมัครเครือข่ายทีมแรงงานภาคตะวันออก & ภาคกลาง</div>
                <h2 class="section-title" style="margin:0 0 6px;">มีทีมจับกุ้ง คัดไซซ์ หรือแพ็กสินค้า? เข้าร่วมเครือข่าย ShrimpMarket ฟรี</h2>
                <p class="section-sub" style="margin:0;">
                  ลงทะเบียนระดับทีมตามมาตรฐาน PDPA ระบุทักษะ (จับกุ้ง / คัดไซซ์ / แพ็กสินค้า) อำเภอ จังหวัด และเรทค่าแรง เพื่อให้ฟาร์มค้นหาและจองงานได้ทันที
                </p>
              </div>
              <button type="button" class="btn btn--coral btn--lg" data-action="open-worker-apply">
                ${icon('user-plus', 17)} <span>สมัครงานทีมจับ-คัด-แพ็ก</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      <footer class="public-footer">
        <div class="public-container" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div class="text-xs text-muted">
            © 2026 ShrimpMarket • แพลตฟอร์มตลาดกลางวางแผนซื้อขายกุ้งสดจากฟาร์มโดยตรง (ติดต่อผ่าน LINE OA / โทรศัพท์ ไม่มีระบบตัดบัตรออนไลน์)
          </div>
          <div>
            <a href="#/admin-login" class="text-xs text-muted" style="text-decoration:none; opacity:0.65;" data-action="open-admin-login">
              Admin Portal
            </a>
          </div>
        </div>
      </footer>
    </div>
  `;
}
