/**
 * ShrimpMarket — Landed Cost Calculator View (Core Engine UI + Multi-Farm Comparison)
 */

import { calculateLandedCost } from '../core/landedCost.js';
import { getSpecies, getProvinceName } from '../core/workflow.js';
import { icon } from './icons.js';
import { renderProvinceCombobox } from './provinceCombobox.js';

const STATUS_BADGE_MAP = {
  Verified: 'badge--green',
  Estimated: 'badge--warning',
  'User Input': 'badge--ocean',
  Missing: 'badge--danger',
};

export function renderCalculatorView(state, activeUser, calcState) {
  const result = calculateLandedCost(calcState, state);

  const provinceOpts = (selectedId) =>
    state.provinces
      .map((p) => `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${p.nameTh} (${p.region})</option>`)
      .join('');

  const foamOpts = state.costRates.packaging.foamBoxes
    .map((b) => `<option value="${b.sizeKg}" ${Number(calcState.boxSizeKg) === b.sizeKg ? 'selected' : ''}>${b.label} — ${b.price} บ./กล่อง</option>`)
    .join('');

  const breakdownRows = result.breakdown
    .map((row) => {
      const valText =
        row.low === row.high
          ? `${row.low.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บ.`
          : `${row.low.toLocaleString()} – ${row.high.toLocaleString()} บ.`;
      return `
        <tr>
          <td>
            <strong>${row.label}</strong>
            <div style="font-size:0.76rem; color:var(--ink-muted);">${row.note}</div>
          </td>
          <td style="white-space:nowrap;"><strong>${valText}</strong></td>
          <td><span class="badge ${STATUS_BADGE_MAP[row.status] || 'badge--gray'}">${row.status}</span></td>
        </tr>
      `;
    })
    .join('');

  // Multi-farm comparison (Free: max 1, Pro/Admin: up to 5 farms side-by-side)
  const isProCompare = Boolean(activeUser && (activeUser.role !== 'buyer' || activeUser.tier === 'pro'));
  const maxCompare = isProCompare ? 5 : 1;
  const compareLots = state.lots.slice(0, maxCompare);
  const compareRows = compareLots
    .map((lot) => {
      const sp = getSpecies(lot.speciesId);
      const c = calculateLandedCost(
        {
          ...calcState,
          farmPricePerKg: lot.farmPricePerKg,
          originProvinceId: lot.provinceId,
        },
        state
      );
      return `
        <tr>
          <td><strong>${lot.farmerName}</strong><br/><span style="font-size:0.76rem; color:var(--ink-muted);">${getProvinceName(state, lot.provinceId)}</span></td>
          <td>${sp.nameTh} (${lot.sizeLabel})</td>
          <td>${lot.farmPricePerKg} บ./กก.</td>
          <td>${c.distanceKm} กม. (~${c.transitHours} ชม.)</td>
          <td><strong style="color:var(--shrimp-orange);">${c.landedCostLow.toFixed(2)} – ${c.landedCostHigh.toFixed(2)} บ./กก.</strong></td>
          <td>
            <button type="button" class="btn btn--orange btn--sm" data-action="open-rfq" data-lot-id="${lot.id}">ขอ RFQ</button>
          </td>
        </tr>
      `;
    })
    .join('');

  const freshnessAlertClass =
    result.freshness.level === 'danger'
      ? 'alert--danger'
      : result.freshness.level === 'warning'
      ? 'alert--warning'
      : 'alert--success';

  return `
    <div class="section-head">
      <div>
        <h2 class="section-title">เครื่องคำนวณต้นทุนถึงมือผู้ซื้อ (Landed Cost Calculator)</h2>
        <p class="section-sub">
          สูตรมาตรฐาน BRD: (ราคากุ้ง + จับ + คัด + แพ็ก + น้ำแข็ง + บรรจุภัณฑ์ + ขนส่ง + อื่นๆ) ÷ น้ำหนักสุทธิปลายทาง
        </p>
      </div>
      <span class="badge badge--ocean">อ้างอิง BR-12: แสดงช่วงต่ำ–สูงเมื่อมีค่า Estimated</span>
    </div>

    <div class="alert ${freshnessAlertClass}">
      <strong style="display:inline-flex; align-items:center; gap:6px;">${icon(result.freshness.level === 'safe' ? 'check-circle' : 'alert-triangle', 16)} <span>${result.freshness.title}</span></strong>
      <div style="margin-top:4px; font-weight:400;">${result.freshness.detail}</div>
    </div>

    <div class="grid-2" style="margin-bottom:24px;">
      <form id="landedCostForm" class="card">
        <h3 style="margin:0 0 12px; font-size:1.05rem;">กรอกพารามิเตอร์การจับและขนส่ง</h3>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label" for="calcWeightKg">ปริมาณกุ้ง (กก.)</label>
            <input id="calcWeightKg" class="form-control" type="number" min="10" step="10" value="${calcState.weightKg}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="calcFarmPrice">ราคาหน้าฟาร์ม (บาท/กก.)</label>
            <input id="calcFarmPrice" class="form-control" type="number" min="1" step="1" value="${calcState.farmPricePerKg}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="calcOriginProv">จังหวัดต้นทาง (ฟาร์ม)</label>
            ${renderProvinceCombobox({ id: 'calcOriginProv', provinces: state.provinces, selectedId: calcState.originProvinceId, showRegion: true })}
          </div>
          <div class="form-group">
            <label class="form-label" for="calcDestProv">จังหวัดปลายทาง (ผู้ซื้อ)</label>
            ${renderProvinceCombobox({ id: 'calcDestProv', provinces: state.provinces, selectedId: calcState.destinationProvinceId, showRegion: true })}
          </div>
          <div class="form-group">
            <label class="form-label" for="calcCatchingMode">รูปแบบแรงงานจับ/คัด/แพ็ก</label>
            <select id="calcCatchingMode" class="form-control">
              <option value="pond_lump" ${calcState.catchingMode === 'pond_lump' && !calcState.hasOwnWorkers ? 'selected' : ''}>จ้างทีมเหมาบ่อ (4,000–6,000 บ./รอบ)</option>
              <option value="daily" ${calcState.catchingMode === 'daily' && !calcState.hasOwnWorkers ? 'selected' : ''}>จ้างรายวัน (300–400 บ./คน)</option>
              <option value="own" ${calcState.hasOwnWorkers || calcState.catchingMode === 'own' ? 'selected' : ''}>ฟาร์มมีคนงานเอง (ค่าแรง = 0 บาท)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="calcIceMode">รูปแบบน้ำแข็ง</label>
            <select id="calcIceMode" class="form-control">
              <option value="range_brd" ${calcState.iceMode === 'range_brd' ? 'selected' : ''}>ประมาณการ BRD (1:1 ก้อน ถึง 1:1.5 บด)</option>
              <option value="block" ${calcState.iceMode === 'block' ? 'selected' : ''}>น้ำแข็งก้อน (2.25 บ./กก.)</option>
              <option value="crushed" ${calcState.iceMode === 'crushed' ? 'selected' : ''}>น้ำแข็งบด (2.75 บ./กก.)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="calcPackagingType">บรรจุภัณฑ์</label>
            <select id="calcPackagingType" class="form-control">
              <option value="foam" ${calcState.packagingType === 'foam' ? 'selected' : ''}>กล่องโฟมมาตรฐาน</option>
              <option value="crate" ${calcState.packagingType === 'crate' ? 'selected' : ''}>ลังพลาสติกหมุนเวียน (40–200 ลิตร)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="calcBoxSizeKg">ขนาดกล่องโฟม</label>
            <select id="calcBoxSizeKg" class="form-control">${foamOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="calcTransportMode">วิธีขนส่ง (เลือกได้ 3 แบบ)</label>
            <select id="calcTransportMode" class="form-control">
              <option value="cold_truck" ${calcState.transportMode === 'cold_truck' ? 'selected' : ''}>รถห้องเย็นเหมา/รวมเที่ยว (กลาง 1,875 บ./เที่ยว)</option>
              <option value="chilled_parcel" ${calcState.transportMode === 'chilled_parcel' ? 'selected' : ''}>พัสดุแช่เย็นตามน้ำหนัก (90–410 บ./กล่อง)</option>
              <option value="farm_own" ${calcState.transportMode === 'farm_own' ? 'selected' : ''}>รถฟาร์มส่งเอง (กรอกราคาเอง / 0 บ.)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="calcTempC">อุณหภูมิห้องเย็นที่ตรวจวัด (°C, เกณฑ์ 2–8°C)</label>
            <input id="calcTempC" class="form-control" type="number" step="0.5" value="${calcState.tempC ?? 3.5}" />
          </div>
          ${
            calcState.transportMode === 'farm_own'
              ? `<div class="form-group">
                  <label class="form-label" for="calcFarmOwnFee">ค่ารถฟาร์มส่งเอง (บาท)</label>
                  <input id="calcFarmOwnFee" class="form-control" type="number" min="0" value="${calcState.farmOwnTransportCost || 0}" />
                </div>`
              : ''
          }
          <div class="form-group">
            <label class="form-label" for="calcOtherCost">ค่าใช้จ่ายอื่น (บาท)</label>
            <input id="calcOtherCost" class="form-control" type="number" min="0" value="${calcState.otherCost || 0}" />
          </div>
        </div>
      </form>

      <div class="card">
        <div class="landed-box">
          <div style="font-size:0.8rem; color:#BAE6FD;">ต้นทุนถึงมือผู้ซื้อ (Landed Cost)</div>
          <div id="landedCostHeadline" class="landed-box__value">${result.displayLandedCost}</div>
          <div style="font-size:0.82rem; color:#E0F2FE; display:flex; flex-wrap:wrap; gap:12px;">
            <span>ระยะทาง: <strong>${result.distanceKm} กม. (~${result.transitHours} ชม.)</strong></span>
            <span>น้ำหนักถึงมือ: <strong>${result.deliveredWeightLow}–${result.deliveredWeightHigh} กก.</strong> (สูญเสีย ${result.lossLowPct}–${result.lossHighPct}%)</span>
          </div>
        </div>

        <h3 style="margin:0 0 10px; font-size:0.98rem;">รายละเอียดต้นทุนแยกตามรายการ (Cost Breakdown)</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>รายการต้นทุน</th>
                <th>มูลค่า (บาท)</th>
                <th>สถานะข้อมูล</th>
              </tr>
            </thead>
            <tbody>${breakdownRows}</tbody>
            <tfoot>
              <tr style="background:var(--ocean-soft); font-weight:800;">
                <td>ต้นทุนรวมทั้งหมด</td>
                <td colspan="2">${result.totalCostLow.toLocaleString()} – ${result.totalCostHigh.toLocaleString()} บาท</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="section-head">
        <div>
          <h3 class="section-title" style="font-size:1.08rem;">ตารางเปรียบเทียบต้นทุนถึงมือหลายฟาร์ม (FR-18)</h3>
          <p class="section-sub">
            ${isProCompare ? 'สิทธิ์ Buyer Pro / Admin: เปรียบเทียบได้สูงสุด 5 ฟาร์มพร้อมกัน' : 'สิทธิ์ Buyer Free: เปรียบเทียบได้ทีละ 1 ฟาร์ม (อัปเกรด Pro เพื่อเทียบสูงสุด 5 ฟาร์มพร้อมกัน)'}
          </p>
        </div>
        <span class="badge ${isProCompare ? 'badge--orange' : 'badge--gray'}">แสดง ${compareLots.length} / สูงสุด ${maxCompare} ฟาร์ม</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>ฟาร์ม / ต้นทาง</th>
              <th>ชนิด / ไซซ์</th>
              <th>ราคาหน้าฟาร์ม</th>
              <th>ระยะทาง / เวลา</th>
              <th>ต้นทุนถึงมือประมาณการ</th>
              <th>ดำเนินการ</th>
            </tr>
          </thead>
          <tbody>${compareRows}</tbody>
        </table>
      </div>
    </div>
  `;
}
