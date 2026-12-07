/**
 * ShrimpMarket — หน้าแรกตลาดกลางสไตล์ E-Commerce & B2B Marketplace (Bekampi + Food Project + Big C / Lotus's)
 *
 * องค์ประกอบหลัก:
 * 1. Top Navigation Bar: โลโก้ + ช่องค้นหาขนาดใหญ่ตรงกลาง + ปุ่มเข้าสู่ระบบ/สมัครสมาชิก + แถบหมวดหมู่กุ้ง
 * 2. Hero Motion Showcase: แบนเนอร์ภาพเคลื่อนไหว Smooth Ken Burns สไตล์ Flagship Storefront
 * 3. Storefront 2 คอลัมน์ (สไตล์ Big C / Lotus's):
 *    - แถบตัวกรองด้านซ้าย (Filter Sidebar): จังหวัดนำร่อง 3 จังหวัด, ชนิดกุ้ง, ไซซ์ (ตัว/กก.), สถานะ, ฟาร์ม Verified
 *    - การ์ดล็อตกุ้งด้านขวา (3 คอลัมน์): รูป 4:3, ป้าย Verified & พร้อมจับ/พร้อมส่ง, ชื่อสเปกชัด, ราคาหน้าฟาร์ม, ปุ่ม "ดูสเปก & สั่งจองล็อตนี้"
 * 4. โซนแนวโน้มราคาตลาดย้อนหลัง (2024–2026 ค้าปลีก vs ค้าส่ง) จากกรมการค้าภายใน (mex.moc.go.th)
 * 5. ห้ามใช้ Emoji เด็ดขาด และซ่อนเครื่องมือภายใน/Admin Portal ไว้จนกว่าจะเข้าสู่ระบบ
 */

import { icon } from './icons.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { getLots } from '../services/db.js';
import { SHRIMP_SPECIES } from '../data/seed.js';
import { MOC_SOURCES, queryHistoricalPrices } from '../data/mocPrices.js';

export const PILOT_PROVINCE_IDS = Object.freeze(['chachoengsao', 'chonburi', 'samut_sakhon']);

export const SIZE_FILTER_OPTIONS = Object.freeze([
  { id: 'all', label: 'ทุกขนาดไซซ์' },
  { id: '30', label: 'ไซซ์ใหญ่ (30 ตัว/กก.)', min: 25, max: 35 },
  { id: '40', label: 'ไซซ์กลาง-ใหญ่ (38–45 ตัว/กก.)', min: 36, max: 45 },
  { id: '50', label: 'ไซซ์มาตรฐาน (45–55 ตัว/กก.)', min: 45, max: 58 },
  { id: '60_70', label: 'ไซซ์เล็ก (60–70 ตัว/กก.)', min: 59, max: 85 },
  { id: '15_25', label: 'กุ้งแม่น้ำ / กุลาดำ (12–25 ตัว/กก.)', min: 10, max: 25 },
]);

export const HERO_MOTION_SLIDES = Object.freeze([
  {
    image: 'assets/hero-shrimp-pond.png',
    eyebrow: 'B2B Seafood & Aquaculture Marketplace',
    title: 'สั่งจองกุ้งสดตรงจากฟาร์ม 3 จังหวัดนำร่อง สเปกไซซ์ชัดเจน ราคาหน้าบ่อโปร่งใส',
    subtitle: 'เชื่อมต่อร้านอาหาร โรงแรม และผู้ค้าส่งตรงถึงฟาร์มมาตรฐานในฉะเชิงเทรา ชลบุรี และสมุทรสาคร ไม่มีคนกลางบวกราคา',
  },
  {
    image: 'assets/hero-sea-farm.png',
    eyebrow: 'เทียบราคากลางกรมการค้าภายในย้อนหลังหลายปี',
    title: 'เช็กแนวโน้มราคาค้าส่ง-ค้าปลีก ก่อนตัดสินใจสั่งจองล็อตกุ้งล่วงหน้า',
    subtitle: 'วิเคราะห์ราคาตลาดอ้างอิงรายเดือน รายไตรมาส และรายปี ครบทุกชนิดกุ้งและขนาดไซซ์',
  },
  {
    image: 'assets/hero-shrimp-harvest.png',
    eyebrow: 'วางแผนจับ คัดไซซ์ และขนส่งห้องเย็นในระบบเดียว',
    title: 'คุมความสด 2–8°C ตั้งแต่หน้าบ่อจนถึงครัวของคุณ',
    subtitle: 'เข้าสู่ระบบเพื่อคำนวณต้นทุนถึงมือสุทธิ (Landed Cost) และติดตามสถานะคำสั่งซื้อแบบ Real-time',
  },
]);

/**
 * สร้างกราฟเส้น SVG แสดงแนวโน้มราคากุ้งย้อนหลัง (รายเดือน / รายไตรมาส / รายปี)
 */
function renderHistoricalPriceSvgChart(chartData, priceMode = 'wholesale') {
  const { labels, series } = chartData;
  if (!labels.length || !series.length) {
    return '<div class="text-sm text-muted text-center" style="padding:24px;">ไม่พบข้อมูลราคาตามเงื่อนไขที่เลือก</div>';
  }

  const getVal = (pt) => (priceMode === 'retail' ? pt.retail : pt.wholesale);
  const allVals = series.flatMap((s) => s.points.map(getVal)).filter((v) => v !== null && v !== undefined);
  if (!allVals.length) return '';

  const minY = Math.max(0, Math.floor((Math.min(...allVals) - 12) / 10) * 10);
  const maxY = Math.ceil((Math.max(...allVals) + 12) / 10) * 10;
  const W = 780;
  const H = 265;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yToPx = (val) => padT + plotH - ((val - minY) / Math.max(1, maxY - minY)) * plotH;
  const xToPx = (idx) => (labels.length === 1 ? padL + plotW / 2 : padL + (idx / (labels.length - 1)) * plotW);

  const ySteps = 4;
  const gridLines = Array.from({ length: ySteps + 1 }, (_, i) => {
    const val = Math.round(minY + ((maxY - minY) * i) / ySteps);
    const y = yToPx(val);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="4 4" />
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#64748B">${val.toLocaleString()}</text>
    `;
  }).join('');

  const xAxisLabels = labels
    .map(
      (lbl, i) =>
        `<text x="${xToPx(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#64748B">${lbl}</text>`
    )
    .join('');

  const paths = series
    .map((s) => {
      const validPts = s.points
        .map((pt, i) => ({ x: xToPx(i), y: getVal(pt) !== null ? yToPx(getVal(pt)) : null, val: getVal(pt), lbl: pt.label }))
        .filter((p) => p.y !== null);
      const poly = validPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const dots = validPts
        .map(
          (p) =>
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#FFFFFF" stroke="${s.color}" stroke-width="2.2"><title>${s.sizeLabel} (${p.lbl}): ${p.val} บ./กก.</title></circle>`
        )
        .join('');
      return `<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${poly}" />${dots}`;
    })
    .join('');

  const legend = series
    .map(
      (s) => `
      <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.8rem; font-weight:700; color:var(--ink-primary);">
        <span style="width:12px; height:4px; border-radius:2px; background:${s.color}; display:inline-block;"></span>
        ${s.sizeLabel} (${(priceMode === 'retail' ? s.latestRetail : s.latestWholesale).toLocaleString()} บ./กก.)
      </span>`
    )
    .join('');

  return `
    <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:14px;">${legend}</div>
    <div style="width:100%; overflow-x:auto;">
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; min-width:540px; height:auto; display:block;" role="img" aria-label="กราฟแนวโน้มราคากุ้งย้อนหลัง">
        ${gridLines}
        ${xAxisLabels}
        ${paths}
      </svg>
    </div>
  `;
}

/**
 * เรนเดอร์หน้าตลาดกลางสาธารณะสไตล์ Bekampi + Food Project + Big C / Lotus's
 */
export function renderLandingPage(state, uiState = {}) {
  const slideIdx = ((Number(uiState.heroSlideIdx || 0) % HERO_MOTION_SLIDES.length) + HERO_MOTION_SLIDES.length) % HERO_MOTION_SLIDES.length;
  const filters = uiState.publicFilters || {
    speciesId: 'all',
    provinceId: 'all',
    sizeBand: 'all',
    listingType: 'all',
    verifiedOnly: false,
    search: '',
  };
  const priceFilter = uiState.priceFilter || { speciesId: 'whiteleg', period: 'yearly', year: 'all', mode: 'wholesale' };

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
          ${icon('store', 14)} <span>ล็อตกุ้งทั้งหมด</span>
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
        <a href="#price-trends" class="ecom-cat-pill ecom-cat-pill--accent">
          ${icon('trending-up', 14)} <span>ราคากลาง & แนวโน้มย้อนหลัง</span>
        </a>
      </div>
    </div>
  `;

  // แถบตัวกรองด้านซ้าย (Filter Sidebar สไตล์ Big C / Lotus's)
  const pilotProvinces = state.provinces.filter((p) => PILOT_PROVINCE_IDS.includes(p.id));
  const filterSidebarHtml = `
    <aside class="ecom-filter-sidebar" aria-label="ตัวกรองสินค้า">
      <div class="ecom-filter-card">
        <div class="ecom-filter-head">
          <strong style="display:flex; align-items:center; gap:6px;">${icon('search', 15)} ตัวกรองล็อตกุ้ง</strong>
          <button type="button" class="btn-link-reset" data-action="pub-reset-filters">ล้างค่า</button>
        </div>

        <div class="ecom-filter-group">
          <div class="ecom-filter-label">จังหวัดฟาร์ม (3 จังหวัดนำร่อง)</div>
          <div class="ecom-radio-list">
            <label class="ecom-radio-item">
              <input type="radio" name="pubProvRadio" value="all" ${filters.provinceId === 'all' ? 'checked' : ''} />
              <span>ทุกจังหวัดนำร่อง</span>
            </label>
            ${pilotProvinces
              .map(
                (p) => `
              <label class="ecom-radio-item">
                <input type="radio" name="pubProvRadio" value="${p.id}" ${filters.provinceId === p.id ? 'checked' : ''} />
                <span>จ.${p.nameTh}</span>
              </label>`
              )
              .join('')}
          </div>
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

  // การ์ดสินค้าด้านขวา (3 คอลัมน์ สไตล์ Food Project + Big C / Lotus's)
  const productCardsHtml = pilotLots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const provName = getProvinceName(state, lot.provinceId);
      const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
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
            </div>
          </div>

          <div class="ecom-product-card__body">
            <div class="ecom-product-card__spec-tag">${icon('map-pin', 12)} จ.${provName} • ${lot.pondName}</div>
            <h3 class="ecom-product-card__title">${sp.nameTh} คัดไซซ์ ${lot.sizeLabel} — ${lot.farmerName} จ.${provName}</h3>
            <div class="ecom-product-card__stock">
              คงเหลือ <strong>${availKg.toLocaleString()} กก.</strong> | ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.
            </div>
            <div class="ecom-product-card__price-block">
              <div class="ecom-product-card__price">${lot.farmPricePerKg.toLocaleString()} <span>บาท/กก.</span></div>
              <div class="ecom-product-card__price-note">ราคาหน้าฟาร์ม — ล็อกอินเพื่อคำนวณต้นทุนถึงมือและสั่งจอง</div>
            </div>
            <button type="button" class="btn btn--coral btn--block ecom-product-card__cta" data-action="open-auth" data-auth-tab="login">
              ${icon('file-text', 15)} <span>ดูสเปก & สั่งจองล็อตนี้</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  // 3. โซนแนวโน้มราคาตลาดย้อนหลัง (2024–2026 ค้าปลีก vs ค้าส่ง)
  const chartData = queryHistoricalPrices({
    speciesId: priceFilter.speciesId,
    period: priceFilter.period,
    year: priceFilter.year,
  });

  const comparisonRowsHtml = chartData.series
    .map((s) => {
      const gap = s.latestRetail - s.latestWholesale;
      const gapPct = s.latestWholesale > 0 ? ((gap / s.latestWholesale) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td><strong>${s.speciesName}</strong></td>
          <td>${s.sizeLabel}</td>
          <td><strong class="text-ocean">${s.latestWholesale.toLocaleString()} บ./กก.</strong></td>
          <td><strong>${s.latestRetail.toLocaleString()} บ./กก.</strong></td>
          <td><span class="badge badge--slate">+${gap.toLocaleString()} บ. (+${gapPct}%)</span></td>
        </tr>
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
              <div class="brand-mark__tag">B2B ตลาดกลางกุ้งสดจากฟาร์ม</div>
            </div>
          </a>

          <div class="ecom-search-box" role="search">
            <span class="ecom-search-icon">${icon('search', 17)}</span>
            <input
              id="pubFilterSearch"
              class="ecom-search-input"
              type="search"
              placeholder="ค้นหากุ้งขาว, กุ้งก้ามกราม, ไซซ์ตัว/กก. หรือจังหวัดฟาร์ม..."
              value="${filters.search || ''}"
            />
          </div>

          <div class="public-header__actions">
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
                <h2 class="section-title">ล็อตกุ้งสดจาก 3 จังหวัดนำร่อง (${pilotLots.length} รายการ)</h2>
                <p class="section-sub">ฉะเชิงเทรา • ชลบุรี • สมุทรสาคร — สเปกไซซ์มาตรฐานสำหรับร้านอาหาร โรงแรม และผู้ค้าส่ง</p>
              </div>
              <span class="badge badge--ocean">${icon('shield-check', 13)} ไม่มีตะกร้าตัดเงิน • ขอใบเสนอราคาตรงถึงฟาร์ม</span>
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

          <!-- HISTORICAL PRICE TRENDS (RETAIL VS WHOLESALE MOC) -->
          <section id="price-trends" style="margin-top:44px;">
            <div class="section-head">
              <div>
                <h2 class="section-title">แนวโน้มราคาตลาดอ้างอิงย้อนหลัง (ค้าปลีก vs ค้าส่ง)</h2>
                <p class="section-sub">ข้อมูลย้อนหลังรายเดือน รายไตรมาส และรายปี (2024–2026) แยกตามชนิดและไซซ์กุ้ง</p>
              </div>
            </div>

            <div class="card">
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; margin-bottom:18px;">
                <div>
                  <label class="form-label" for="priceSpeciesSelect">ชนิดกุ้ง</label>
                  <select id="priceSpeciesSelect" class="input">
                    ${SHRIMP_SPECIES.map((sp) => `<option value="${sp.id}" ${priceFilter.speciesId === sp.id ? 'selected' : ''}>${sp.nameTh}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="form-label" for="pricePeriodSelect">มุมมองช่วงเวลา</label>
                  <select id="pricePeriodSelect" class="input">
                    <option value="yearly" ${priceFilter.period === 'yearly' ? 'selected' : ''}>ไล่ดูรายปี (2024–2026)</option>
                    <option value="quarterly" ${priceFilter.period === 'quarterly' ? 'selected' : ''}>รายไตรมาส (Q1–Q4)</option>
                    <option value="monthly" ${priceFilter.period === 'monthly' ? 'selected' : ''}>รายเดือน</option>
                  </select>
                </div>
                <div>
                  <label class="form-label" for="priceYearSelect">เลือกปี</label>
                  <select id="priceYearSelect" class="input">
                    <option value="all" ${priceFilter.year === 'all' ? 'selected' : ''}>ทุกปี (2024–2026)</option>
                    <option value="2026" ${priceFilter.year === '2026' ? 'selected' : ''}>ปี 2026</option>
                    <option value="2025" ${priceFilter.year === '2025' ? 'selected' : ''}>ปี 2025</option>
                    <option value="2024" ${priceFilter.year === '2024' ? 'selected' : ''}>ปี 2024</option>
                  </select>
                </div>
                <div>
                  <label class="form-label" for="priceModeSelect">เส้นกราฟที่แสดง</label>
                  <select id="priceModeSelect" class="input">
                    <option value="wholesale" ${priceFilter.mode === 'wholesale' ? 'selected' : ''}>ราคาค้าส่ง (Wholesale)</option>
                    <option value="retail" ${priceFilter.mode === 'retail' ? 'selected' : ''}>ราคาค้าปลีก (Retail)</option>
                  </select>
                </div>
              </div>

              ${renderHistoricalPriceSvgChart(chartData, priceFilter.mode)}

              <div class="table-wrap" style="margin-top:18px;">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>ชนิดกุ้ง</th>
                      <th>ไซซ์ (ตัว/กก.)</th>
                      <th>ราคาค้าส่ง (Wholesale)</th>
                      <th>ราคาค้าปลีก (Retail)</th>
                      <th>ส่วนต่างค้าปลีก-ค้าส่ง</th>
                    </tr>
                  </thead>
                  <tbody>${comparisonRowsHtml}</tbody>
                </table>
              </div>

              <div class="text-xs text-muted" style="margin-top:14px; display:flex; flex-direction:column; gap:4px;">
                <div><strong>แหล่งข้อมูลอ้างอิงอย่างเป็นทางการ:</strong></div>
                <div>• <a href="${MOC_SOURCES.retail.url}" target="_blank" rel="noopener noreferrer" style="color:var(--ocean-primary);">${MOC_SOURCES.retail.label} (mex.moc.go.th/page/dit/checkprice/type/R/catid/2)</a></div>
                <div>• <a href="${MOC_SOURCES.wholesale.url}" target="_blank" rel="noopener noreferrer" style="color:var(--ocean-primary);">${MOC_SOURCES.wholesale.label} (mex.moc.go.th/page/dit/checkprice/type/W/catid/2)</a></div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer class="public-footer">
        <div class="public-container" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div class="text-xs text-muted">
            © 2026 ShrimpMarket • แพลตฟอร์มตลาดกลางวางแผนซื้อขายกุ้งสด B2B/B2C (ไม่มีตะกร้าสินค้าและการตัดบัตรออนไลน์)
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
