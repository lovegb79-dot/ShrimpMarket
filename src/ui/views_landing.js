/**
 * ShrimpMarket — หน้าตลาดกลางสาธารณะก่อนเข้าสู่ระบบ (Flagship Storefront Public Landing Page)
 *
 * ออกแบบตามมาตรฐาน Apple & Samsung Minimalist Storefront:
 * 1. Hero Section ภาพเคลื่อนไหว Smooth Ken Burns Motion แสดงฟาร์มกุ้งและบ่อเลี้ยงมาตรฐาน
 * 2. รายการล็อตกุ้งเฉพาะ 3 จังหวัดนำร่อง (ฉะเชิงเทรา, ชลบุรี, สมุทรสาคร) ครบทุกชนิดและไซซ์
 *    แสดงเฉพาะราคาหน้าฟาร์ม และปุ่ม "ดูรายละเอียด / สั่งซื้อ" (พาล็อกอินเพื่อคำนวณต้นทุนถึงมือและสั่งซื้อ)
 * 3. กราฟเส้น SVG และตารางเปรียบเทียบราคากลางย้อนหลัง (2024–2026) ค้าปลีก vs ค้าส่ง
 *    เลือกดูได้แบบ รายเดือน / รายไตรมาส / รายปี พร้อมอ้างอิงกรมการค้าภายใน กระทรวงพาณิชย์
 * 4. ซ่อนเครื่องคำนวณต้นทุนถึงมือ เมนูจัดการฟาร์ม ทีมคนงาน ขนส่ง และหลังบ้านทั้งหมดจนกว่าจะล็อกอิน
 * 5. ห้ามใช้ Emoji เด็ดขาด — ใช้ Vector SVG Icons เท่านั้น
 */

import { icon } from './icons.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { getLots } from '../services/db.js';
import { SHRIMP_SPECIES } from '../data/seed.js';
import { MOC_SOURCES, queryHistoricalPrices } from '../data/mocPrices.js';

export const PILOT_PROVINCE_IDS = Object.freeze(['chachoengsao', 'chonburi', 'samut_sakhon']);

export const HERO_MOTION_SLIDES = Object.freeze([
  {
    image: 'assets/hero-shrimp-pond.png',
    eyebrow: 'ตลาดกลางซื้อขายกุ้งสดจากฟาร์มโดยตรง',
    title: 'กุ้งสดตรงจากบ่อ 3 จังหวัดนำร่อง วางแผนจับและสั่งซื้อได้อย่างมั่นใจ',
    subtitle: 'คัดสรรล็อตกุ้งขาว กุ้งก้ามกราม กุ้งกุลาดำ และกุ้งมังกร จากฟาร์มตรวจสอบมาตรฐานในฉะเชิงเทรา ชลบุรี และสมุทรสาคร',
  },
  {
    image: 'assets/hero-sea-farm.png',
    eyebrow: 'ข้อมูลราคากลางโปร่งใสย้อนหลังหลายปี',
    title: 'เทียบราคาหน้าฟาร์มกับราคากลางกรมการค้าภายในก่อนตัดสินใจ',
    subtitle: 'ดูแนวโน้มราคาค้าส่งและค้าปลีกย้อนหลังรายเดือน รายไตรมาส และรายปี เพื่อวางแผนต้นทุนอย่างแม่นยำ',
  },
  {
    image: 'assets/hero-shrimp-harvest.png',
    eyebrow: 'คุมความสดด้วยระบบห้องเย็นมาตรฐาน',
    title: 'เชื่อมฟาร์ม ทีมจับ และรถห้องเย็น ครบจบในระบบเดียวหลังเข้าสู่ระบบ',
    subtitle: 'เข้าสู่ระบบเพื่อคำนวณต้นทุนถึงมือ สั่งซื้อล็อตกุ้ง และติดตามสถานะตั้งแต่บ่อเลี้ยงจนถึงปลายทาง',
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
  const H = 270;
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
 * เรนเดอร์หน้าตลาดกลางสาธารณะก่อนเข้าสู่ระบบ
 */
export function renderLandingPage(state, uiState = {}) {
  const slideIdx = ((Number(uiState.heroSlideIdx || 0) % HERO_MOTION_SLIDES.length) + HERO_MOTION_SLIDES.length) % HERO_MOTION_SLIDES.length;
  const filters = uiState.publicFilters || { speciesId: 'all', provinceId: 'all', listingType: 'all', search: '' };
  const priceFilter = uiState.priceFilter || { speciesId: 'whiteleg', period: 'yearly', year: 'all', mode: 'wholesale' };

  // 1. Hero Motion Slider (Smooth Ken Burns)
  const slidesHtml = HERO_MOTION_SLIDES.map(
    (s, i) => `
      <div class="hero-motion-slide ${i === slideIdx ? 'is-active' : ''}">
        <div class="hero-motion-bg" style="background-image: linear-gradient(120deg, rgba(15, 23, 42, 0.84) 0%, rgba(15, 76, 129, 0.62) 58%, rgba(15, 23, 42, 0.72) 100%), url('${s.image}');"></div>
        <div class="hero-motion-content">
          <div class="hero-eyebrow">${icon('waves', 14)} <span>${s.eyebrow}</span></div>
          <h1 class="hero-slide__title">${s.title}</h1>
          <p class="hero-slide__desc">${s.subtitle}</p>
          <div class="hero-slide__actions">
            <a href="#pilot-lots" class="btn btn--coral btn--lg">
              <span>เลือกล็อตกุ้ง 3 จังหวัดนำร่อง</span> ${icon('arrow-right', 17)}
            </a>
            <button type="button" class="btn btn--glass btn--lg" data-action="open-auth" data-auth-tab="login">
              ${icon('log-in', 17)} <span>เข้าสู่ระบบ / สั่งซื้อ</span>
            </button>
          </div>
        </div>
      </div>`
  ).join('');

  const dotsHtml = HERO_MOTION_SLIDES.map(
    (_, i) =>
      `<button type="button" class="slider-dot ${i === slideIdx ? 'is-active' : ''}" data-action="hero-slide-to" data-slide="${i}" aria-label="ภาพที่ ${i + 1}"></button>`
  ).join('');

  // 2. รายการล็อตกุ้งเฉพาะ 3 จังหวัดนำร่องเท่านั้น (ฉะเชิงเทรา, ชลบุรี, สมุทรสาคร)
  const pilotLots = getLots({
    speciesId: filters.speciesId || 'all',
    provinceId: filters.provinceId || 'all',
    search: filters.search || '',
  }).filter((lot) => {
    if (!PILOT_PROVINCE_IDS.includes(lot.provinceId)) return false;
    if (filters.listingType && filters.listingType !== 'all' && lot.listingType !== filters.listingType) return false;
    return true;
  });

  const pilotProvinceOptions = state.provinces
    .filter((p) => PILOT_PROVINCE_IDS.includes(p.id))
    .map((p) => `<option value="${p.id}" ${filters.provinceId === p.id ? 'selected' : ''}>จังหวัด${p.nameTh}</option>`)
    .join('');

  const speciesOptions = SHRIMP_SPECIES.map(
    (sp) => `<option value="${sp.id}" ${filters.speciesId === sp.id ? 'selected' : ''}>${sp.nameTh}</option>`
  ).join('');

  const lotCardsHtml = pilotLots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const provName = getProvinceName(state, lot.provinceId);
      const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
      return `
        <article class="lot-card">
          <div class="lot-card__img-wrap">
            <img src="${lot.shrimpImage || sp.image}" alt="${sp.nameTh}" class="lot-card__img" />
            <div class="lot-card__badges">
              <span class="badge ${lot.listingType === 'pre_harvest' ? 'badge--ocean' : 'badge--green'}">
                ${lot.listingType === 'pre_harvest' ? 'ล่วงหน้าก่อนจับ' : 'พร้อมส่งทันที'}
              </span>
              ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์มยืนยันตัวตน</span>` : ''}
            </div>
          </div>
          <div class="lot-card__body">
            <h3 class="lot-card__title">${sp.nameTh} • ไซซ์ ${lot.sizeLabel}</h3>
            <div class="text-sm text-muted" style="display:flex; align-items:center; gap:5px;">
              ${icon('map-pin', 14)} <span>จังหวัด${provName} • ${lot.farmerName}</span>
            </div>
            <div class="text-xs text-muted" style="display:flex; gap:10px; flex-wrap:wrap; margin-top:4px;">
              <span>${icon('calendar', 12)} ช่วงจับ ${lot.harvestDateStart} – ${lot.harvestDateEnd}</span>
              <span>คงเหลือ <strong style="color:var(--ink-primary);">${availKg.toLocaleString()} กก.</strong></span>
            </div>
            <div class="lot-card__price-row">
              <div>
                <div class="text-xs text-muted">ราคาหน้าฟาร์ม</div>
                <div class="lot-card__price">${lot.farmPricePerKg.toLocaleString()} <span class="text-xs">บาท/กก.</span></div>
              </div>
              <div style="text-align:right;">
                <div class="text-xs text-muted">ขั้นต่ำ (MOQ)</div>
                <strong class="text-sm text-ocean">${lot.moqKg.toLocaleString()} กก.</strong>
              </div>
            </div>
            <div class="lot-card__actions">
              <button type="button" class="btn btn--coral btn--block btn--sm" data-action="open-auth" data-auth-tab="login">
                ${icon('arrow-right', 15)} <span>ดูรายละเอียด / สั่งซื้อ</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  // 3. กราฟและตารางแนวโน้มราคาตลาดย้อนหลัง (2024–2026 ค้าปลีก vs ค้าส่ง)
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
      <header class="public-header">
        <div class="public-header__inner">
          <a href="#top" class="brand-mark">
            <img src="assets/logo.svg" alt="ShrimpMarket" class="brand-mark__img" />
            <div>
              <div class="brand-mark__name">ShrimpMarket</div>
              <div class="brand-mark__tag">ตลาดกลางซื้อขายกุ้งสดจากฟาร์ม</div>
            </div>
          </a>

          <nav class="public-nav-tabs" aria-label="เมนูหลัก">
            <a href="#pilot-lots" class="pub-nav-btn is-active">${icon('store', 15)} <span>ล็อตกุ้ง 3 จังหวัดนำร่อง</span></a>
            <a href="#price-trends" class="pub-nav-btn">${icon('trending-up', 15)} <span>แนวโน้มราคาย้อนหลัง</span></a>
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

      <main class="public-main" id="top">
        <div class="public-container">
          <!-- HERO MOTION SECTION -->
          <section class="hero-motion-wrap" aria-label="ภาพรวมตลาดกลางกุ้งสด">
            ${slidesHtml}
            <div class="hero-motion-dots">${dotsHtml}</div>
          </section>

          <!-- SECTION 1: 3 PILOT PROVINCES MARKETPLACE -->
          <section id="pilot-lots" style="margin-top:32px;">
            <div class="section-head">
              <div>
                <h2 class="section-title">ล็อตกุ้งสดจาก 3 จังหวัดนำร่อง (${pilotLots.length} ล็อต)</h2>
                <p class="section-sub">ฉะเชิงเทรา • ชลบุรี • สมุทรสาคร — เข้าสู่ระบบเพื่อคำนวณต้นทุนถึงมือและส่งคำสั่งซื้อตรงถึงฟาร์ม</p>
              </div>
              <span class="badge badge--ocean">${icon('shield-check', 13)} ราคาหน้าฟาร์มโปร่งใส</span>
            </div>

            <div class="card" style="margin-bottom:18px;">
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;">
                <input id="pubFilterSearch" class="input" type="search" placeholder="ค้นหาฟาร์ม ไซซ์ (30, 40, 50, 60, 70)..." value="${filters.search || ''}" />
                <select id="pubFilterProvince" class="input">
                  <option value="all">ทุกจังหวัดนำร่อง (3 จังหวัด)</option>
                  ${pilotProvinceOptions}
                </select>
                <select id="pubFilterSpecies" class="input">
                  <option value="all">ทุกชนิดกุ้ง (4 ชนิด)</option>
                  ${speciesOptions}
                </select>
                <select id="pubFilterType" class="input">
                  <option value="all" ${filters.listingType === 'all' ? 'selected' : ''}>ทั้งล่วงหน้า & พร้อมส่ง</option>
                  <option value="pre_harvest" ${filters.listingType === 'pre_harvest' ? 'selected' : ''}>ล่วงหน้าก่อนจับ</option>
                  <option value="ready_stock" ${filters.listingType === 'ready_stock' ? 'selected' : ''}>พร้อมส่งทันที</option>
                </select>
              </div>
            </div>

            ${pilotLots.length
              ? `<div class="lot-grid">${lotCardsHtml}</div>`
              : `<div class="card text-center" style="padding:36px;"><p class="text-muted">ไม่พบล็อตกุ้งใน 3 จังหวัดนำร่องตามตัวกรองที่เลือก</p></div>`}
          </section>

          <!-- SECTION 2: MULTI-YEAR HISTORICAL PRICE TRENDS (RETAIL VS WHOLESALE MOC) -->
          <section id="price-trends" style="margin-top:42px;">
            <div class="section-head">
              <div>
                <h2 class="section-title">แนวโน้มราคาตลาดย้อนหลัง (ค้าปลีก vs ค้าส่ง)</h2>
                <p class="section-sub">ไล่ดูราคาย้อนหลังได้แบบรายเดือน รายไตรมาส และรายปี (2024–2026) แยกตามชนิดและไซซ์กุ้ง</p>
              </div>
            </div>

            <div class="card" style="margin-bottom:18px;">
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
            © 2026 ShrimpMarket • ตลาดกลางวางแผนซื้อขายกุ้งสดจากฟาร์ม (ไม่มีตะกร้าสินค้าและการตัดบัตรออนไลน์)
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
