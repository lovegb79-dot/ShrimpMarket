/**
 * ShrimpMarket — หน้าแรกตลาดกลางซื้อขายกุ้งสดจากฟาร์ม (Public Storefront)
 *
 * องค์ประกอบหลัก:
 * 1. Top Navigation Bar: โลโก้ + ช่องค้นหาขนาดใหญ่ตรงกลาง + ปุ่มเข้าสู่ระบบ/สมัครสมาชิก + แถบหมวดหมู่กุ้ง
 * 2. Hero Motion Showcase: แบนเนอร์ภาพเคลื่อนไหว Smooth Ken Burns แสดงฟาร์มกุ้งและบ่อเลี้ยงมาตรฐาน
 * 3. Storefront 2 คอลัมน์:
 *    - แถบตัวกรองด้านซ้าย (Filter Sidebar): จังหวัดนำร่อง 3 จังหวัด, ชนิดกุ้ง, ไซซ์ (ตัว/กก.), สถานะ, ฟาร์ม Verified
 *    - การ์ดสินค้าด้านขวา (3 คอลัมน์): สินค้าตัวอย่าง 14 รายการจากหลายฟาร์มหลายขนาด พร้อมรูปจริง แสดงเฉพาะราคาขาย
 * 4. ห้ามใช้ Emoji เด็ดขาด และซ่อนเครื่องมือภายใน/Admin Portal ไว้จนกว่าจะเข้าสู่ระบบ
 */

import { icon } from './icons.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { getLots } from '../services/db.js';
import { SHRIMP_SPECIES } from '../data/seed.js';

export const PILOT_PROVINCE_IDS = Object.freeze(['chachoengsao', 'chonburi', 'samut_sakhon']);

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
    subtitle: 'ดูปริมาณคงเหลือ รอบจับ และราคาขายต่อกิโลกรัมได้อย่างชัดเจนก่อนส่งคำสั่งซื้อตรงถึงฟาร์ม',
  },
  {
    image: 'assets/hero-shrimp-harvest.png',
    eyebrow: 'วางแผนจับ คัดไซซ์ และขนส่งห้องเย็นในระบบเดียว',
    title: 'คุมความสด 2–8°C ตั้งแต่หน้าบ่อจนถึงมือคุณ',
    subtitle: 'เข้าสู่ระบบเพื่อคำนวณต้นทุนถึงมือ สั่งซื้อล็อตกุ้ง และติดตามสถานะคำสั่งซื้อแบบ Real-time',
  },
]);

/**
 * เรนเดอร์หน้าตลาดกลางสาธารณะก่อนเข้าสู่ระบบ (แสดงเฉพาะราคาขาย ไม่แสดงราคาค้าปลีก/ค้าส่ง และไม่มีคำว่า B2B)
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

  // การ์ดสินค้าด้านขวา (3 คอลัมน์ แสดงเฉพาะราคาขาย พร้อมรูปจริง)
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
            <h3 class="ecom-product-card__title">${sp.nameTh} คัดไซซ์ ${lot.sizeLabel} — ${lot.farmerName}</h3>
            <div class="ecom-product-card__stock">
              คงเหลือ <strong>${availKg.toLocaleString()} กก.</strong> | ขั้นต่ำ ${lot.moqKg.toLocaleString()} กก.
            </div>
            <div class="ecom-product-card__price-block">
              <div class="text-xs text-muted">ราคาขาย</div>
              <div class="ecom-product-card__price">${lot.farmPricePerKg.toLocaleString()} <span>บาท/กก.</span></div>
              <div class="ecom-product-card__price-note">เข้าสู่ระบบเพื่อคำนวณต้นทุนถึงมือและสั่งซื้อ</div>
            </div>
            <button type="button" class="btn btn--coral btn--block ecom-product-card__cta" data-action="open-auth" data-auth-tab="login">
              ${icon('file-text', 15)} <span>ดูสเปก & สั่งจองล็อตนี้</span>
            </button>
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
                <p class="section-sub">ฉะเชิงเทรา • ชลบุรี • สมุทรสาคร — เลือกชมล็อตกุ้งหลากหลายฟาร์มและขนาดไซซ์ พร้อมส่งและจองล่วงหน้า</p>
              </div>
              <span class="badge badge--ocean">${icon('shield-check', 13)} ซื้อขายตรงจากฟาร์ม • สั่งจองและติดตามสถานะได้จริง</span>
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
        </div>
      </main>

      <footer class="public-footer">
        <div class="public-container" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div class="text-xs text-muted">
            © 2026 ShrimpMarket • แพลตฟอร์มตลาดกลางวางแผนซื้อขายกุ้งสดจากฟาร์มโดยตรง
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
