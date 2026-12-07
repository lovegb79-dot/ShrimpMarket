/**
 * ShrimpMarket — Public Landing Page (Before Login ONLY)
 * - Clear, friendly Thai marketplace messaging (ZERO internal jargon: no BR-12, 10 สถานะ, จสค. 13 หลัก, APD, Pre-Harvest Planning Platform)
 * - ZERO Admin KPIs, ZERO platform revenue, ZERO emojis (Vector SVG icons ONLY)
 * - Includes Public Marketplace Preview Cards with estimated landed cost + "เข้าสู่ระบบเพื่อขอใบเสนอราคา"
 * - Mobile-first comparison cards (no horizontal table overflow on phones)
 */

import { icon } from './icons.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { calculateLandedCost } from '../core/landedCost.js';
import { getLots } from '../services/db.js';

export const HERO_SLIDES = [
  {
    id: 'slide-1',
    eyebrow: 'ตลาดกลางซื้อขายกุ้งสดจากฟาร์มโดยตรง',
    title: 'ตลาดกลางซื้อขายกุ้งออนไลน์ ค้นหาล็อตกุ้งสดจากฟาร์ม เทียบต้นทุนถึงมือก่อนตัดสินใจ',
    subtitle: 'เชื่อมเกษตรกรผู้เลี้ยงกุ้งกับผู้ซื้อโดยตรง พร้อมวางแผนวันจับ จองทีมจับกุ้ง และจัดหารถห้องเย็นได้ครบในที่เดียว',
    image: 'assets/hero-shrimp-pond.png',
    metric: 'ซื้อขายตรงจากบ่อ • ตรวจสอบราคาหน้าฟาร์มและค่าขนส่งได้ชัดเจน',
  },
  {
    id: 'slide-2',
    eyebrow: 'คำนวณต้นทุนรวมถึงมืออย่างโปร่งใส',
    title: 'รู้ราคารวมค่าจับและค่าส่งถึงมือก่อนตกลงซื้อขาย',
    subtitle: 'ช่วยผู้ซื้อและร้านอาหารคำนวณต้นทุนจริงครบทุกขั้นตอน ทั้งราคากุ้งหน้าฟาร์ม ค่าจับ-คัดไซซ์ น้ำแข็ง กล่องโฟม และรถห้องเย็น',
    image: 'assets/hero-sea-farm.png',
    metric: 'เปรียบเทียบความคุ้มค่าจากหลายฟาร์มได้ก่อนส่งคำขอใบเสนอราคา',
  },
  {
    id: 'slide-3',
    eyebrow: 'วางแผนจับและขนส่งล่วงหน้าอย่างมั่นใจ',
    title: 'จองล็อตกุ้งล่วงหน้า ลดความเสี่ยงทั้งฝั่งฟาร์มและผู้ซื้อ',
    subtitle: 'เกษตรกรวางแผนจับกุ้งได้ตรงตามความต้องการตลาด ผู้ซื้อได้กุ้งสดตรงไซซ์ ส่งตรงด้วยรถห้องเย็นควบคุมอุณหภูมิถึงปลายทาง',
    image: 'assets/hero-shrimp-harvest.png',
    metric: 'ครอบคลุมกุ้งขาว กุ้งก้ามกราม กุ้งกุลาดำ และกุ้งมังกร จากฟาร์มมาตรฐาน',
  },
];

const COMPARISON_ROWS = [
  {
    topic: 'ช่วงเวลาการซื้อขาย',
    oldWay: 'ต้องรอจับกุ้งขึ้นบ่อก่อนแล้วค่อยหาคนซื้อ ทำให้รีบขายและเสี่ยงถูกกดราคา',
    newWay: 'จองล็อตกุ้งและนัดวันจับล่วงหน้าได้ ทำให้ฟาร์มได้ราคาดีและผู้ซื้อได้ของตรงตามแผน',
  },
  {
    topic: 'ความชัดเจนของต้นทุนรวม',
    oldWay: 'รู้เฉพาะราคาหน้าบ่อ ไม่เห็นค่าแรงจับ ค่าน้ำแข็ง กล่องโฟม และค่ารถห้องเย็นรวมกัน',
    newWay: 'เห็นต้นทุนถึงมือโดยประมาณครบทุกรายการก่อนตัดสินใจขอใบเสนอราคา',
  },
  {
    topic: 'การประสานงานจับและขนส่ง',
    oldWay: 'ต้องโทรตามทีมจับและรถห้องเย็นแยกกัน เสี่ยงคิวชนและขาดรถในวันจับจริง',
    newWay: 'เชื่อมโยงทีมจับกุ้งและผู้ขนส่งห้องเย็นเข้ากับรอบจับในระบบเดียว',
  },
  {
    topic: 'ความน่าเชื่อถือและคุณภาพ',
    oldWay: 'ตรวจสอบแหล่งที่มาของฟาร์มและประวัติความสดระหว่างขนส่งได้ยาก',
    newWay: 'ฟาร์มผ่านการตรวจสอบมาตรฐาน พร้อมบันทึกอุณหภูมิห้องเย็นและรีวิวจากผู้ซื้อจริง',
  },
];

export function renderLandingPage(state, activeSlideIdx = 0) {
  const slideIdx = ((activeSlideIdx % HERO_SLIDES.length) + HERO_SLIDES.length) % HERO_SLIDES.length;

  const slidesHtml = HERO_SLIDES.map(
    (s, i) => `
      <div class="hero-slide ${i === slideIdx ? 'is-active' : ''}" style="background-image: linear-gradient(120deg, rgba(15, 23, 42, 0.84) 0%, rgba(15, 76, 129, 0.68) 55%, rgba(15, 23, 42, 0.74) 100%), url('${s.image}');">
        <div class="hero-slide__content">
          <div class="hero-eyebrow">${icon('waves', 15)} <span>${s.eyebrow}</span></div>
          <h1 class="hero-slide__title">${s.title}</h1>
          <p class="hero-slide__desc">${s.subtitle}</p>
          <div class="hero-slide__meta">${icon('shield-check', 16)} <span>${s.metric}</span></div>
          <div class="hero-slide__actions">
            <button type="button" class="btn btn--coral btn--lg" data-action="open-auth" data-auth-tab="register">
              <span>สมัครสมาชิกเพื่อเริ่มซื้อขาย</span> ${icon('arrow-right', 18)}
            </button>
            <button type="button" class="btn btn--glass btn--lg" data-action="open-auth" data-auth-tab="login">
              ${icon('log-in', 18)} <span>เข้าสู่ระบบ</span>
            </button>
          </div>
        </div>
      </div>
    `
  ).join('');

  const dotsHtml = HERO_SLIDES.map(
    (_, i) => `<button type="button" class="slider-dot ${i === slideIdx ? 'is-active' : ''}" data-action="hero-slide-to" data-slide="${i}" aria-label="สไลด์ที่ ${i + 1}"></button>`
  ).join('');

  // Public Marketplace Preview Cards (4 flagship lots across species)
  const previewLots = getLots().slice(0, 4);
  const previewCardsHtml = previewLots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const provName = getProvinceName(state, lot.provinceId);
      const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
      const est = calculateLandedCost(
        {
          weightKg: Math.min(1000, Math.max(lot.moqKg, availKg || 500)),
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
                ${lot.listingType === 'pre_harvest' ? 'เปิดจองรอบจับล่วงหน้า' : 'กุ้งสดพร้อมส่ง'}
              </span>
              ${lot.farmerVerified ? `<span class="badge badge--green">${icon('shield-check', 12)} ฟาร์มตรวจสอบแล้ว</span>` : ''}
            </div>
          </div>
          <div class="lot-card__body">
            <h3 class="lot-card__title">${sp.nameTh} • ไซซ์ ${lot.sizeLabel}</h3>
            <div class="text-sm text-muted" style="display:flex; align-items:center; gap:5px;">
              ${icon('map-pin', 14)} <span>ฟาร์มจังหวัด${provName} • คงเหลือ ${availKg.toLocaleString()} กก.</span>
            </div>
            <div class="lot-card__price-row">
              <div>
                <div class="text-xs text-muted">ราคาหน้าฟาร์ม</div>
                <div class="lot-card__price">${lot.farmPricePerKg.toLocaleString()} <span class="text-xs">บ./กก.</span></div>
              </div>
              <div style="text-align:right;">
                <div class="text-xs text-muted">ต้นทุนถึงมือโดยประมาณ (กทม.)</div>
                <strong class="text-sm text-ocean">${est.landedCostLow.toFixed(0)}–${est.landedCostHigh.toFixed(0)} บ./กก.</strong>
              </div>
            </div>
            <div class="lot-card__actions">
              <button type="button" class="btn btn--coral btn--block btn--sm" data-action="open-auth" data-auth-tab="login">
                ${icon('log-in', 15)} <span>เข้าสู่ระบบเพื่อขอใบเสนอราคา</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const compareTableRows = COMPARISON_ROWS.map(
    (r) => `
      <tr>
        <td><strong>${r.topic}</strong></td>
        <td class="text-muted">${r.oldWay}</td>
        <td><strong class="text-ocean">${r.newWay}</strong></td>
      </tr>`
  ).join('');

  const compareMobileCards = COMPARISON_ROWS.map(
    (r) => `
      <article class="compare-mobile-card">
        <h3 class="compare-mobile-card__title">${r.topic}</h3>
        <div class="compare-mobile-card__row compare-mobile-card__row--old">
          <span class="compare-mobile-card__tag">วิธีซื้อขายแบบเดิม</span>
          <p>${r.oldWay}</p>
        </div>
        <div class="compare-mobile-card__row compare-mobile-card__row--new">
          <span class="compare-mobile-card__tag">ShrimpMarket</span>
          <p>${r.newWay}</p>
        </div>
      </article>`
  ).join('');

  const refRows = state.referencePrices
    .map((r) => {
      const sp = getSpecies(r.speciesId);
      return `
        <tr>
          <td><strong>${sp.nameTh}</strong> <span class="text-muted">(${sp.nameEn})</span></td>
          <td>${r.sizeLabel}</td>
          <td><strong class="text-ocean">${r.refPricePerKg.toLocaleString()} บาท/กก.</strong></td>
          <td>${r.source}</td>
          <td>${r.date}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <header class="public-header">
      <div class="public-header__inner">
        <a href="#top" class="brand-mark">
          <span class="brand-mark__icon">${icon('waves', 20)}</span>
          <span class="brand-mark__text">ShrimpMarket</span>
        </a>
        <nav class="public-header__links" aria-label="ส่วนแนะนำโครงการ">
          <a href="#public-marketplace" class="public-link">ล็อตกุ้งที่เปิดขาย</a>
          <a href="#bento-section" class="public-link">จุดเด่นแพลตฟอร์ม</a>
          <a href="#compare-section" class="public-link">เปรียบเทียบระบบ</a>
          <a href="#public-prices" class="public-link">ราคาอ้างอิงตลาด</a>
        </nav>
        <div class="public-header__actions">
          <button type="button" class="btn btn--ghost" data-action="open-auth" data-auth-tab="login">
            ${icon('log-in', 16)} <span>เข้าสู่ระบบ</span>
          </button>
          <button type="button" class="btn btn--coral" data-action="open-auth" data-auth-tab="register">
            <span>สมัครสมาชิก</span>
          </button>
        </div>
      </div>
    </header>

    <main id="top" class="landing-main">
      <!-- 1. Hero Showcase Slider -->
      <section class="hero-slider" aria-label="สไลด์แนะนำตลาดกลางซื้อขายกุ้ง ShrimpMarket">
        <div class="hero-slider__track">${slidesHtml}</div>
        <div class="hero-slider__controls">
          <button type="button" class="slider-arrow" data-action="hero-prev" aria-label="สไลด์ก่อนหน้า">${icon('chevron-left', 20)}</button>
          <div class="slider-dots">${dotsHtml}</div>
          <button type="button" class="slider-arrow" data-action="hero-next" aria-label="สไลด์ถัดไป">${icon('chevron-right', 20)}</button>
        </div>
      </section>

      <!-- 2. Public Marketplace Preview (Shows how buying/selling works immediately) -->
      <section id="public-marketplace" class="landing-section">
        <div class="landing-section__head">
          <span class="eyebrow-pill">${icon('layers', 14)} <span>ล็อตกุ้งสดจากฟาร์มที่เปิดให้จองตอนนี้</span></span>
          <h2 class="landing-title">ตัวอย่างล็อตกุ้งที่เปิดขายบนตลาดกลาง</h2>
          <p class="landing-subtitle">เปรียบเทียบราคาหน้าฟาร์มและต้นทุนถึงมือโดยประมาณจากฟาร์มกุ้งในจังหวัดสำคัญ ก่อนเข้าสู่ระบบเพื่อขอใบเสนอราคา</p>
        </div>
        <div class="grid-4" style="margin-bottom:0;">
          ${previewCardsHtml}
        </div>
      </section>

      <!-- 3. Problem & Solution Bento Grid -->
      <section id="bento-section" class="landing-section">
        <div class="landing-section__head">
          <span class="eyebrow-pill">${icon('check-circle', 14)} <span>เชื่อมครบทั้ง 4 ฝ่ายในวงการกุ้ง</span></span>
          <h2 class="landing-title">ช่วยให้การซื้อขายกุ้งเป็นเรื่องง่ายและโปร่งใสสำหรับทุกคน</h2>
          <p class="landing-subtitle">ลดความเสี่ยงจากการจับกุ้งแล้วไม่มีคนรับซื้อ และช่วยให้ผู้ซื้อรู้ต้นทุนรวมก่อนตัดสินใจ</p>
        </div>

        <div class="bento-grid">
          <article class="bento-card bento-card--wide">
            <div class="bento-card__icon">${icon('calendar', 22)}</div>
            <h3>สำหรับเกษตรกรและฟาร์มกุ้ง</h3>
            <p class="bento-card__problem">ปัญหาเดิม: จับกุ้งขึ้นบ่อแล้วต้องรีบขายทันที ทำให้เสี่ยงถูกกดราคาและหาคนจับฉุกเฉินยาก</p>
            <p class="bento-card__solution">ทางออก: ลงประกาศรอบจับล่วงหน้า แบ่งขายให้ผู้ซื้อหลายรายได้ และจองทีมจับกุ้งล่วงหน้าอย่างเป็นระบบ</p>
          </article>

          <article class="bento-card">
            <div class="bento-card__icon">${icon('calculator', 22)}</div>
            <h3>สำหรับผู้ซื้อ ร้านอาหาร และแพกุ้ง</h3>
            <p class="bento-card__problem">ปัญหาเดิม: ไม่ทราบต้นทุนจริงจนกว่าสินค้าจะส่งถึงร้าน เพราะมีค่าจับ น้ำแข็ง และค่ารถแยกส่วน</p>
            <p class="bento-card__solution">ทางออก: เทียบราคาหน้าฟาร์มกับต้นทุนรวมถึงมือได้ทันที พร้อมเทียบราคาอ้างอิงตลาดกลาง</p>
          </article>

          <article class="bento-card">
            <div class="bento-card__icon">${icon('users', 22)}</div>
            <h3>สำหรับทีมคนงานจับและคัดไซซ์</h3>
            <p class="bento-card__problem">ปัญหาเดิม: ตารางงานไม่แน่นอน คิวซ้อนทับกัน และประสานงานวันจับลำบาก</p>
            <p class="bento-card__solution">ทางออก: จัดการคิวงานล่วงหน้าตามพื้นที่รับงาน พร้อมบันทึกน้ำหนักชั่งจริงหน้าบ่ออย่างชัดเจน</p>
          </article>

          <article class="bento-card bento-card--wide">
            <div class="bento-card__icon">${icon('truck', 22)}</div>
            <h3>สำหรับผู้ให้บริการรถห้องเย็น</h3>
            <p class="bento-card__problem">ปัญหาเดิม: วางแผนรอบวิ่งล่วงหน้ายากและขาดข้อมูลยืนยันความเย็นระหว่างขนส่ง</p>
            <p class="bento-card__solution">ทางออก: เสนอราคาค่าขนส่งต่องาน อัปเดตสถานะจัดส่ง และบันทึกอุณหภูมิตู้แช่เพื่อรักษาความสดจนถึงมือผู้ซื้อ</p>
          </article>
        </div>
      </section>

      <!-- 4. Comparison Section (Desktop Table + Mobile Stacked Cards) -->
      <section id="compare-section" class="landing-section">
        <div class="landing-section__head">
          <span class="eyebrow-pill">${icon('clipboard-check', 14)} <span>ความแตกต่างที่ชัดเจน</span></span>
          <h2 class="landing-title">เปรียบเทียบวิธีซื้อขายแบบเดิม กับ ShrimpMarket</h2>
        </div>

        <div class="surface-card compare-desktop-wrap">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>หัวข้อเปรียบเทียบ</th>
                  <th>วิธีซื้อขายแบบเดิม</th>
                  <th>ShrimpMarket</th>
                </tr>
              </thead>
              <tbody>${compareTableRows}</tbody>
            </table>
          </div>
        </div>

        <div class="compare-mobile-list" aria-label="ตารางเปรียบเทียบแบบการ์ดสำหรับมือถือ">
          ${compareMobileCards}
        </div>
      </section>

      <!-- 5. Public Market Reference Prices -->
      <section id="public-prices" class="landing-section">
        <div class="landing-section__head">
          <span class="eyebrow-pill">${icon('bar-chart', 14)} <span>ข้อมูลราคาอ้างอิงตลาด</span></span>
          <h2 class="landing-title">ตารางราคาอ้างอิงตลาดกุ้งเบื้องต้น</h2>
          <p class="landing-subtitle">อ้างอิงจากกรมการค้าภายใน กระทรวงพาณิชย์ และตลาดทะเลไทย เพื่อใช้ประกอบการตัดสินใจ</p>
        </div>

        <div class="surface-card">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ชนิดกุ้ง</th>
                  <th>ขนาดไซซ์</th>
                  <th>ราคาอ้างอิง</th>
                  <th>แหล่งข้อมูล</th>
                  <th>วันที่อัปเดต</th>
                </tr>
              </thead>
              <tbody>${refRows}</tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 6. Bottom Sign In / Register CTA -->
      <section class="landing-cta">
        <div class="landing-cta__box">
          <div>
            <h2>เริ่มต้นซื้อขายกุ้งสดจากฟาร์มอย่างมั่นใจ</h2>
            <p>เข้าสู่ระบบเพื่อค้นหาล็อตกุ้ง คำนวณต้นทุนถึงมือ และส่งคำขอใบเสนอราคาโดยตรงกับฟาร์ม</p>
          </div>
          <div class="landing-cta__actions">
            <button type="button" class="btn btn--coral btn--lg" data-action="open-auth" data-auth-tab="register">สมัครสมาชิกใหม่</button>
            <button type="button" class="btn btn--outline-white btn--lg" data-action="open-auth" data-auth-tab="login">เข้าสู่ระบบ</button>
          </div>
        </div>
      </section>
    </main>
  `;
}
