/**
 * ShrimpMarket — Complete 6-Role Workflow & Business Rules Engine
 * Covers: BR-01..BR-21, FR-01..FR-27, 10-Status Deal Lifecycle + Cancelled,
 * Matching Score (BR-05), Stock Reserve/Restore (BR-03/04), RFQ Quota (BR-17),
 * Crew 24h Booking & Actual Weighing (BR-07/09), Transport Quotes (BR-11),
 * APD Verification & Mandatory Deal APD (BR-19), 3-Part Reviews (BR-16),
 * Real vs Sample KPI Separation (BR-18), and Super Admin System Settings + Admin Logs.
 */

import { SHRIMP_SPECIES, DEAL_STATUS_LABELS } from '../data/seed.js';
import { getState, saveState, uid } from './store.js';
import {
  calculateLandedCost,
  haversineDistanceKm,
  normalizeColdChainType,
  round2,
} from './landedCost.js';

export const CREW_SKILL_TASKS = Object.freeze([
  Object.freeze({ code: 'catching', labelTh: 'จับกุ้ง', keywords: ['จับ', 'catching', 'harvest'] }),
  Object.freeze({ code: 'sorting', labelTh: 'คัดไซซ์', keywords: ['คัด', 'sorting', 'sort'] }),
  Object.freeze({ code: 'packing', labelTh: 'แพ็กสินค้า', keywords: ['แพ็ก', 'packing', 'pack'] }),
]);

export function getSpecies(speciesId) {
  return SHRIMP_SPECIES.find((s) => s.id === speciesId) || SHRIMP_SPECIES[0];
}

export function getProvinceName(state, provinceId) {
  const p = (state?.provinces || []).find(
    (x) => x.id === provinceId || x.uuid === provinceId || x.code === provinceId || x.name_th === provinceId || x.nameTh === provinceId
  );
  return p ? (p.name_th || p.nameTh) : provinceId;
}

export function getReferencePriceForLot(state, lot) {
  const sameSpecies = state.referencePrices.filter((r) => r.speciesId === lot.speciesId);
  if (!sameSpecies.length) return null;
  const mid = (Number(lot.sizeMinPcs) + Number(lot.sizeMaxPcs)) / 2;
  let best = sameSpecies[0];
  let bestDiff = Infinity;
  for (const r of sameSpecies) {
    const rMid = (r.minPcs + r.maxPcs) / 2;
    const diff = Math.abs(rMid - mid);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = r;
    }
  }
  return best;
}

/**
 * BR-20: Buyer Free vs Buyer Pro lot visibility rules
 * - Pre-harvest > 7 days before harvest: Pro only (Free sees <= 7 days)
 * - Promo lots: Pro sees immediately; Free sees after 12 hours
 */
export function isLotVisibleToUser(state, lot, user) {
  if (!user || user.role !== 'buyer') return { visible: true, reason: '' };
  if (user.tier === 'pro') return { visible: true, reason: '' };

  const maxFreeDays = state.systemSettings.freeBuyerPreHarvestDays ?? 7;
  const earlyHours = state.systemSettings.promoEarlyAccessHours ?? 12;

  if (lot.listingType === 'pre_harvest' && Number(lot.daysUntilHarvest) > maxFreeDays) {
    return {
      visible: false,
      lockedReason: `สิทธิ์ Buyer Pro: เห็นประกาศล่วงหน้า ${state.systemSettings.proBuyerPreHarvestDays} วันก่อนจับ (Free เห็นล่วงหน้า ${maxFreeDays} วัน)`,
    };
  }
  if (lot.isPromo && Number(lot.promoPublishedHoursAgo) < earlyHours) {
    return {
      visible: false,
      lockedReason: `ล็อตโปรโมชัน: สิทธิ์ Buyer Pro เห็นก่อน ${earlyHours} ชม. (เปิดให้ Free ในอีก ${earlyHours - Number(lot.promoPublishedHoursAgo)} ชม.)`,
    };
  }
  return { visible: true, reason: '' };
}

/**
 * BR-05: Weighted Matching Score (Size 30, Landed Cost 30, Distance 20, Verified 10, Rating 10)
 */
export function computeMatchScore(state, lot, demand) {
  const w = state.systemSettings.matchingWeights;
  if (lot.speciesId !== demand.speciesId) return { matched: false, score: 0, reasons: [] };
  const availKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
  if (availKg < lot.moqKg) return { matched: false, score: 0, reasons: [] };

  const sizeOverlap = lot.sizeMinPcs <= demand.sizeMaxPcs && lot.sizeMaxPcs >= demand.sizeMinPcs;
  if (!sizeOverlap) return { matched: false, score: 0, reasons: [] };

  const reasons = ['ชนิดกุ้งและช่วงไซซ์ตรงกัน'];
  let score = w.size;

  const lc = calculateLandedCost(
    {
      weightKg: Math.min(demand.volumeKg, availKg),
      farmPricePerKg: lot.farmPricePerKg,
      originProvinceId: lot.provinceId,
      destinationProvinceId: demand.destinationProvinceId,
      transportMode: 'cold_truck',
    },
    state
  );

  if (lc.landedCostLow <= demand.maxLandedPricePerKg) {
    score += w.landedCost;
    reasons.push(`ต้นทุนถึงมืออยู่ในงบ (${lc.landedCostLow.toFixed(0)}–${lc.landedCostHigh.toFixed(0)} ≤ ${demand.maxLandedPricePerKg} บ./กก.)`);
  } else {
    score += Math.round(w.landedCost * 0.4);
  }

  const origin = state.provinces.find((p) => p.id === lot.provinceId);
  const dest = state.provinces.find((p) => p.id === demand.destinationProvinceId);
  const dist = haversineDistanceKm(origin, dest);
  if (dist <= 160) {
    score += w.distance;
    reasons.push(`ระยะทางใกล้ (${dist} กม.)`);
  } else if (dist <= 350) {
    score += Math.round(w.distance * 0.6);
  }

  if (lot.farmerVerified) {
    score += w.verified;
    reasons.push('ฟาร์ม Verified (APD)');
  }

  const farmer = state.users.find((u) => u.id === lot.farmerId);
  const rating = farmer?.ratingAvg || 4.5;
  score += Math.round((rating / 5) * w.rating);

  return { matched: true, score: Math.min(100, score), reasons, landedCost: lc };
}

/**
 * Farmer: Create Pre-harvest or Ready Stock Listing (FR-01, FR-02, FR-03, BR-02)
 */
export function createLotListing(farmerUser, payload) {
  if (!farmerUser || (farmerUser.role !== 'farmer' && farmerUser.role !== 'admin' && farmerUser.role !== 'super_admin')) {
    return { ok: false, error: 'เฉพาะเกษตรกร/ฟาร์มเท่านั้นที่ลงประกาศขายได้' };
  }
  const state = getState();
  const maxDays = state.systemSettings.proBuyerPreHarvestDays ?? 30;
  const daysUntilHarvest = payload.listingType === 'ready_stock' ? 0 : Math.max(0, Number(payload.daysUntilHarvest || 10));
  if (daysUntilHarvest > maxDays) {
    return { ok: false, error: `ลงประกาศล่วงหน้าได้ไม่เกิน ${maxDays} วันก่อนวันจับ (BR-02)` };
  }

  const sp = getSpecies(payload.speciesId);
  const vol = Math.max(10, Number(payload.estimatedVolumeKg || 500));
  const moq = Math.min(vol, Math.max(10, Number(payload.moqKg || 100)));
  const farmPrice = Math.max(1, Number(payload.farmPricePerKg || 150));

  const ref = getReferencePriceForLot(state, {
    speciesId: sp.id,
    sizeMinPcs: Number(payload.sizeMinPcs || 45),
    sizeMaxPcs: Number(payload.sizeMaxPcs || 55),
  });
  const autoPromo = ref ? farmPrice <= ref.refPricePerKg * 0.95 : false;

  const farmerRecord = state.users.find((x) => x.id === farmerUser.id) || farmerUser;
  const provId = payload.provinceId || farmerRecord.provinceId || 'chachoengsao';
  const coldChainType = normalizeColdChainType(payload.coldChainType || farmerRecord.coldChainType || 'chilled');

  const newLot = {
    id: uid('lot'),
    farmerId: farmerUser.id,
    farmerName: farmerRecord.name || farmerUser.name,
    farmerVerified: Boolean(farmerRecord.verified ?? farmerUser.verified),
    provinceId: provId,
    province: String(payload.province || farmerRecord.province || getProvinceName(state, provId)).trim(),
    district: String(payload.district || farmerRecord.district || '').trim(),
    monthlyCapacityKg: Number(payload.monthlyCapacityKg ?? farmerRecord.monthlyCapacityKg ?? 0),
    completedDealsCount: Number(farmerRecord.completedDealsCount ?? 0),
    ratingAvg: Number(farmerRecord.ratingAvg ?? 4.8),
    coldChainType,
    pondName: (payload.pondName || 'บ่อใหม่').trim(),
    listingType: payload.listingType === 'ready_stock' ? 'ready_stock' : 'pre_harvest',
    speciesId: sp.id,
    sizeMinPcs: Number(payload.sizeMinPcs || 45),
    sizeMaxPcs: Number(payload.sizeMaxPcs || 55),
    sizeLabel: `${Number(payload.sizeMinPcs || 45)}–${Number(payload.sizeMaxPcs || 55)} ตัว/กก.`,
    estimatedVolumeKg: vol,
    reservedKg: 0,
    actualWeighedKg: payload.listingType === 'ready_stock' ? vol : null,
    farmPricePerKg: farmPrice,
    moqKg: moq,
    splittable: payload.splittable !== false,
    harvestDateStart: payload.harvestDateStart || '2026-12-20',
    harvestDateEnd: payload.harvestDateEnd || payload.harvestDateStart || '2026-12-22',
    daysUntilHarvest,
    isPromo: Boolean(payload.isPromo) || autoPromo,
    promoPublishedHoursAgo: 0,
    status: 'Published',
    image: payload.image || 'assets/hero-shrimp-pond.png',
    shrimpImage: sp.image,
    notes: (payload.notes || '').trim(),
    is_sample: false,
  };

  state.lots.unshift(newLot);
  saveState(state);
  return { ok: true, lot: newLot };
}

/**
 * Farmer: Submit APD Verification (จสค. 13 หลัก + เลข APD)
 */
export function submitFarmApdVerification(farmerUser, { jorsorkor13, sampleApdNo, docRef }) {
  if (!farmerUser || farmerUser.role !== 'farmer') {
    return { ok: false, error: 'เฉพาะบัญชีเกษตรกรเท่านั้น' };
  }
  const clean13 = String(jorsorkor13 || '').replace(/\D/g, '');
  if (clean13.length !== 13) {
    return { ok: false, error: 'กรุณากรอกเลข จสค. ให้ครบ 13 หลัก' };
  }
  if (!String(sampleApdNo || '').trim()) {
    return { ok: false, error: 'กรุณากรอกเลขที่เอกสาร APD จากการขายครั้งก่อนอย่างน้อย 1 ฉบับ' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === farmerUser.id);
  if (!u) return { ok: false, error: 'ไม่พบบัญชีเกษตรกร' };
  u.apdSubmission = {
    jorsorkor13: clean13,
    sampleApdNo: String(sampleApdNo).trim(),
    docRef: String(docRef || 'แนบสำเนาบัตรประชาชน/หนังสือรับรองบริษัท (เก็บเป็นความลับเฉพาะ Admin)').trim(),
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };
  saveState(state);
  return { ok: true, user: u };
}

/**
 * Buyer: Post Buyer Demand (FR-04: Free max 1, Pro unlimited)
 */
export function createBuyerDemand(buyerUser, payload) {
  if (!buyerUser || buyerUser.role !== 'buyer') {
    return { ok: false, error: 'เฉพาะบัญชีผู้ซื้อเท่านั้นที่ประกาศความต้องการซื้อได้' };
  }
  const state = getState();
  const ownOpen = state.buyerDemands.filter((d) => d.buyerId === buyerUser.id && d.status === 'Open');
  if (buyerUser.tier !== 'pro' && ownOpen.length >= 1) {
    return { ok: false, error: 'บัญชี Buyer Free ประกาศความต้องการซื้อได้สูงสุด 1 รายการ (อัปเกรด Pro เพื่อประกาศไม่จำกัด)' };
  }
  const demand = {
    id: uid('dem'),
    buyerId: buyerUser.id,
    buyerName: buyerUser.name,
    buyerTier: buyerUser.tier,
    speciesId: payload.speciesId || 'whiteleg',
    sizeMinPcs: Number(payload.sizeMinPcs || 45),
    sizeMaxPcs: Number(payload.sizeMaxPcs || 55),
    volumeKg: Math.max(10, Number(payload.volumeKg || 300)),
    receiveDateStart: payload.receiveDateStart || '2026-12-18',
    receiveDateEnd: payload.receiveDateEnd || '2026-12-20',
    destinationProvinceId: payload.destinationProvinceId || buyerUser.provinceId || 'bangkok',
    maxLandedPricePerKg: Math.max(1, Number(payload.maxLandedPricePerKg || 190)),
    status: 'Open',
    createdAt: new Date().toISOString(),
    is_sample: false,
  };
  state.buyerDemands.unshift(demand);
  saveState(state);
  return { ok: true, demand };
}

/**
 * Buyer: Request Pro Upgrade (off-platform activation by Admin)
 */
export function requestBuyerProUpgrade(buyerUser) {
  if (!buyerUser || buyerUser.role !== 'buyer') {
    return { ok: false, error: 'เฉพาะบัญชีผู้ซื้อเท่านั้น' };
  }
  if (buyerUser.tier === 'pro') {
    return { ok: false, error: 'บัญชีนี้เป็น Buyer Pro อยู่แล้ว' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === buyerUser.id);
  u.proRequestPending = true;
  state.notifications.unshift({
    id: uid('noti'),
    role: 'admin',
    message: `${u.name} แจ้งความประสงค์อัปเกรด Buyer Pro (${u.hasUsedProPromo ? state.systemSettings.proMonthlyPrice : state.systemSettings.proFirstMonthPromoPrice} บ. เดือนแรก) — รอ Admin ติดต่อเปิดสิทธิ์นอกระบบ`,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, user: u };
}

/**
 * Buyer: Send RFQ (FR-19, BR-03, BR-17)
 */
export function sendRfq(
  buyerUser,
  { lotId, volumeKg, destinationProvinceId, transportMode = 'cold_truck', coldChainType, note = '' }
) {
  if (!buyerUser || buyerUser.role !== 'buyer') {
    return { ok: false, error: 'เฉพาะบัญชีผู้ซื้อเท่านั้นที่ส่งคำขอใบเสนอราคา (RFQ) ได้' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === buyerUser.id);
  const quota = state.systemSettings.freeBuyerRfqQuotaPerMonth ?? 3;
  if (u.tier !== 'pro' && Number(u.rfqUsedThisMonth || 0) >= quota) {
    return { ok: false, error: `ผู้ซื้อ Free ใช้สิทธิ์ขอใบเสนอราคาครบ ${quota} ครั้ง/เดือนแล้ว (อัปเกรด Pro เพื่อขอ RFQ ไม่จำกัด)` };
  }

  const lot = state.lots.find((l) => l.id === lotId);
  if (!lot) return { ok: false, error: 'ไม่พบล็อตกุ้งที่เลือก' };

  const availableKg = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
  const reqKg = Number(volumeKg || lot.moqKg);
  if (reqKg < lot.moqKg) {
    return { ok: false, error: `ปริมาณขั้นต่ำ (MOQ) ของล็อตนี้คือ ${lot.moqKg.toLocaleString()} กก.` };
  }
  if (reqKg > availableKg) {
    return { ok: false, error: `ปริมาณคงเหลือของล็อตนี้คือ ${availableKg.toLocaleString()} กก. (ป้องกันการขายเกินสต็อก BR-03)` };
  }

  const resolvedColdChainType = normalizeColdChainType(coldChainType || lot.coldChainType || 'chilled');

  const lc = calculateLandedCost(
    {
      weightKg: reqKg,
      farmPricePerKg: lot.farmPricePerKg,
      originProvinceId: lot.provinceId,
      destinationProvinceId: destinationProvinceId || u.provinceId || 'bangkok',
      transportMode,
      coldChainType: resolvedColdChainType,
    },
    state
  );

  const farmer = state.users.find((x) => x.id === lot.farmerId);
  const deal = {
    id: uid('deal'),
    lotId: lot.id,
    speciesId: lot.speciesId,
    sizeLabel: lot.sizeLabel,
    farmerId: lot.farmerId,
    farmerName: lot.farmerName,
    farmerPhone: farmer?.phone || '081-456-7890',
    farmerLine: farmer?.lineId || '@shrimpmarket_oa',
    buyerId: u.id,
    buyerName: u.name,
    buyerTier: u.tier,
    buyerPhone: u.phone,
    originProvinceId: lot.provinceId,
    destinationProvinceId: destinationProvinceId || u.provinceId || 'bangkok',
    volumeKg: reqKg,
    quotedPricePerKg: lot.farmPricePerKg,
    estimatedLandedLow: lc.landedCostLow,
    estimatedLandedHigh: lc.landedCostHigh,
    transportMode,
    coldChainType: resolvedColdChainType,
    transporterId: transportMode === 'farm_own' ? null : 'tr_01',
    transporterName: transportMode === 'farm_own' ? 'รถฟาร์มส่งเอง' : 'อีสเทิร์น โคลด์เชน โลจิสติกส์',
    transportQuoteBaht: lc.breakdown.find((b) => b.key === 'transport')?.low || 0,
    crewId: null,
    crewName: null,
    status: 'RFQ_Sent',
    actualWeighedKg: null,
    actualReceivedKg: null,
    recordedTempC: null,
    transitHours: lc.transitHours,
    actualLossPct: null,
    apdNumber: '',
    reviewed: false,
    stockReserved: true,
    auditTrail: [
      {
        status: 'RFQ_Sent',
        actor: `${u.name} (${u.tier === 'pro' ? 'Buyer Pro' : 'Buyer Free'})`,
        note: note || `ส่งคำสั่งซื้อ / ขอใบเสนอราคา ${reqKg.toLocaleString()} กก. แนบต้นทุนถึงมือประมาณ ${lc.landedCostLow.toFixed(2)}–${lc.landedCostHigh.toFixed(2)} บ./กก.`,
        at: new Date().toISOString(),
      },
    ],
    is_sample: false,
  };

  // หักยอดจองสต็อกอัตโนมัติ (Reserved Stock) และส่งแจ้งเตือน Real-time ไปยังฟาร์มเจ้าของล็อตทันที
  lot.reservedKg = round2(Number(lot.reservedKg || 0) + reqKg);
  u.rfqUsedThisMonth = Number(u.rfqUsedThisMonth || 0) + 1;
  state.deals.unshift(deal);

  if (!Array.isArray(state.notifications)) state.notifications = [];
  const sp = getSpecies(lot.speciesId);
  state.notifications.unshift({
    id: uid('noti'),
    role: 'farmer',
    targetUserId: lot.farmerId,
    dealId: deal.id,
    type: 'new_order',
    title: `คำสั่งซื้อใหม่จาก ${u.name}`,
    message: `${u.name} ส่งคำสั่งซื้อ ${sp.nameTh} ไซซ์ ${lot.sizeLabel} จำนวน ${reqKg.toLocaleString()} กก. (ต้นทุนถึงมือประมาณ ${lc.landedCostLow.toFixed(0)}–${lc.landedCostHigh.toFixed(0)} บ./กก.)`,
    read: false,
    at: new Date().toISOString(),
    is_sample: false,
  });

  saveState(state);
  return { ok: true, deal, landedCost: lc };
}

/**
 * ทำเครื่องหมายว่าฟาร์มอ่านการแจ้งเตือนคำสั่งซื้อแล้ว
 */
export function markNotificationsRead(user) {
  if (!user) return { ok: false };
  const state = getState();
  let changed = false;
  for (const n of state.notifications || []) {
    if ((n.targetUserId === user.id || n.role === user.role) && !n.read) {
      n.read = true;
      changed = true;
    }
  }
  if (changed) saveState(state);
  return { ok: true };
}

/**
 * Auto-generated LINE / Phone Summary Message (FR-24)
 */
export function buildLineContactMessage(state, dealOrLot) {
  const sp = getSpecies(dealOrLot.speciesId);
  const prov = getProvinceName(state, dealOrLot.originProvinceId || dealOrLot.provinceId);
  const vol = dealOrLot.volumeKg || dealOrLot.estimatedVolumeKg;
  const price = dealOrLot.quotedPricePerKg || dealOrLot.farmPricePerKg;
  return [
    `[ShrimpMarket] สอบถาม/เจรจาซื้อขายกุ้ง`,
    `• รหัสอ้างอิง: ${dealOrLot.id}`,
    `• ชนิด/ไซซ์: ${sp.nameTh} (${dealOrLot.sizeLabel})`,
    `• ฟาร์มต้นทาง: ${dealOrLot.farmerName} (${prov})`,
    `• ปริมาณ: ${Number(vol).toLocaleString()} กก. | ราคาหน้าฟาร์ม: ${price} บ./กก.`,
    dealOrLot.estimatedLandedLow
      ? `• ต้นทุนถึงมือประมาณการ: ${dealOrLot.estimatedLandedLow}–${dealOrLot.estimatedLandedHigh} บ./กก.`
      : '',
    `ต้องการยืนยันรอบจับและเงื่อนไขขนส่งห้องเย็นครับ`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 10-Status Deal Lifecycle Transitions + BR-03 / BR-04 Stock Reserve & Restore + BR-19 APD
 */
export function transitionDealStatus(actorUser, dealId, nextStatus, details = {}) {
  const state = getState();
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'ไม่พบดีลที่ระบุ' };
  const lot = state.lots.find((l) => l.id === deal.lotId);

  const prevStatus = deal.status;

  if (nextStatus === 'Quoted') {
    if (details.quotedPricePerKg) deal.quotedPricePerKg = Number(details.quotedPricePerKg);
  }

  if (nextStatus === 'Confirmed') {
    if (lot && prevStatus !== 'Confirmed' && !deal.stockReserved) {
      const remaining = Math.max(0, lot.estimatedVolumeKg - lot.reservedKg);
      if (deal.volumeKg > remaining) {
        return { ok: false, error: `สต็อกคงเหลือไม่พอ (${remaining.toLocaleString()} กก.) ไม่สามารถยืนยันเกินปริมาณล็อตได้ (BR-03)` };
      }
      lot.reservedKg = round2(lot.reservedKg + deal.volumeKg);
      deal.stockReserved = true;
    }
  }

  if (nextStatus === 'Cancelled') {
    const stockDeductedStatuses = ['Confirmed', 'Harvest_In_Progress', 'Packing_Ready', 'In_Transit'];
    if (lot && (deal.stockReserved || stockDeductedStatuses.includes(prevStatus))) {
      lot.reservedKg = Math.max(0, round2(lot.reservedKg - deal.volumeKg));
      deal.stockReserved = false;
    }
  }

  if (nextStatus === 'Harvest_In_Progress' && details.actualWeighedKg) {
    deal.actualWeighedKg = Number(details.actualWeighedKg);
    if (lot) lot.actualWeighedKg = Number(details.actualWeighedKg);
  }

  if (nextStatus === 'In_Transit' || nextStatus === 'Delivered') {
    if (details.recordedTempC !== undefined && details.recordedTempC !== '') {
      deal.recordedTempC = Number(details.recordedTempC);
    }
    if (details.transportQuoteBaht) {
      deal.transportQuoteBaht = Number(details.transportQuoteBaht);
    }
  }

  if (nextStatus === 'Completed') {
    const sp = getSpecies(deal.speciesId);
    const apd = String(details.apdNumber ?? deal.apdNumber ?? '').trim();
    if (state.systemSettings.apdMandatoryEnabled && sp.isMarine && !apd) {
      return {
        ok: false,
        error: `ดีลกุ้งทะเล (${sp.nameTh}) ต้องระบุเลขเอกสาร APD ก่อนปิดเป็น Completed (BR-19)`,
      };
    }
    deal.apdNumber = apd;
    const receivedKg = Number(details.actualReceivedKg || deal.actualReceivedKg || deal.volumeKg);
    deal.actualReceivedKg = receivedKg;
    if (details.recordedTempC !== undefined && details.recordedTempC !== '') {
      deal.recordedTempC = Number(details.recordedTempC);
    }
    const baseSent = deal.actualWeighedKg || deal.volumeKg;
    deal.actualLossPct = baseSent > 0 ? round2(((baseSent - receivedKg) / baseSent) * 100) : 0;
    if (prevStatus !== 'Completed') {
      const farmerUserRecord = state.users.find((u) => u.id === deal.farmerId);
      if (farmerUserRecord) {
        farmerUserRecord.completedDealsCount = Number(farmerUserRecord.completedDealsCount || 0) + 1;
        state.lots.forEach((l) => {
          if (l.farmerId === farmerUserRecord.id) {
            l.completedDealsCount = farmerUserRecord.completedDealsCount;
          }
        });
      }
    }
  }

  deal.status = nextStatus;
  deal.auditTrail.push({
    status: nextStatus,
    actor: actorUser?.name || 'System',
    note: details.note || `เปลี่ยนสถานะเป็น ${DEAL_STATUS_LABELS[nextStatus] || nextStatus}`,
    at: new Date().toISOString(),
  });

  // แจ้งเตือนกลับไปยังผู้ซื้อทันทีเมื่อฟาร์มกดรับออเดอร์หรืออัปเดตสถานะจัดส่ง
  const notifyBuyerStatuses = {
    Quoted: `ฟาร์ม ${deal.farmerName} เสนอราคาคำสั่งซื้อ ${deal.id} (${deal.quotedPricePerKg} บ./กก.) แล้ว`,
    Confirmed: `ฟาร์ม ${deal.farmerName} กดยืนยันรับออเดอร์ ${deal.id} (${deal.volumeKg.toLocaleString()} กก.) ของคุณแล้ว!`,
    Harvest_In_Progress: `ออเดอร์ ${deal.id} กำลังจับและชั่งน้ำหนักจริงหน้าบ่อ`,
    Packing_Ready: `ออเดอร์ ${deal.id} แพ็กน้ำแข็งลงกล่องเสร็จพร้อมจัดส่งแล้ว`,
    In_Transit: `ออเดอร์ ${deal.id} อยู่ระหว่างขนส่งห้องเย็น${deal.recordedTempC != null ? ` (อุณหภูมิ ${deal.recordedTempC}°C)` : ''}`,
    Delivered: `ออเดอร์ ${deal.id} ส่งถึงปลายทางแล้ว กรุณาตรวจรับน้ำหนักจริง`,
    Cancelled: `ออเดอร์ ${deal.id} ถูกยกเลิกและคืนยอดจองเรียบร้อยแล้ว`,
  };
  if (notifyBuyerStatuses[nextStatus] && deal.buyerId) {
    if (!Array.isArray(state.notifications)) state.notifications = [];
    state.notifications.unshift({
      id: uid('noti'),
      role: 'buyer',
      targetUserId: deal.buyerId,
      dealId: deal.id,
      type: `deal_${nextStatus.toLowerCase()}`,
      title: nextStatus === 'Confirmed' ? 'ฟาร์มยืนยันรับออเดอร์แล้ว' : `อัปเดตสถานะออเดอร์ ${deal.id}`,
      message: notifyBuyerStatuses[nextStatus],
      read: false,
      at: new Date().toISOString(),
      is_sample: false,
    });
  }

  saveState(state);
  return { ok: true, deal };
}

/**
 * ชำระเงินและเปิดสิทธิ์สมาชิก Buyer Pro ผ่านระบบทันที (PromptPay QR / บัตรเครดิต / Mobile Banking)
 */
export function payAndActivateBuyerPro(buyerUser, { paymentMethod = 'promptpay', referenceNo = '' } = {}) {
  if (!buyerUser || buyerUser.role !== 'buyer') {
    return { ok: false, error: 'เฉพาะบัญชีผู้ซื้อเท่านั้นที่สามารถสมัครสมาชิก Pro ได้' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === buyerUser.id);
  if (!u) return { ok: false, error: 'ไม่พบข้อมูลบัญชีผู้ซื้อ' };
  if (u.tier === 'pro') {
    return { ok: false, error: 'บัญชีของคุณเป็นสมาชิก Pro อยู่แล้ว' };
  }

  const isFirstPromo = !u.hasUsedProPromo;
  const amount = isFirstPromo
    ? Number(state.systemSettings.proFirstMonthPromoPrice || 290)
    : Number(state.systemSettings.proMonthlyPrice || 490);
  const nowIso = new Date().toISOString();
  const ref = String(referenceNo || `PAY-${Date.now().toString(36).toUpperCase()}`).trim();

  u.tier = 'pro';
  u.hasUsedProPromo = true;
  u.proMonthlyPrice = amount;
  u.proRequestPending = false;
  u.proActivatedAt = nowIso;

  const receipt = {
    id: uid('pay'),
    userId: u.id,
    buyerName: u.name,
    amount,
    method: paymentMethod,
    referenceNo: ref,
    isFirstPromo,
    status: 'verified',
    paidAt: nowIso,
    is_sample: false,
  };
  if (!Array.isArray(state.payments)) state.payments = [];
  state.payments.unshift(receipt);

  if (!Array.isArray(state.notifications)) state.notifications = [];
  state.notifications.unshift({
    id: uid('noti'),
    role: 'buyer',
    targetUserId: u.id,
    type: 'pro_activated',
    title: 'เปิดสิทธิ์สมาชิก Buyer Pro สำเร็จ',
    message: `ชำระเงิน ${amount.toLocaleString()} บาท (${paymentMethod.toUpperCase()} • เลขที่อ้างอิง ${ref}) เรียบร้อยแล้ว สิทธิ์ Pro ใช้งานได้ทันที`,
    read: false,
    at: nowIso,
    is_sample: false,
  });

  if (!Array.isArray(state.adminLogs)) state.adminLogs = [];
  state.adminLogs.unshift({
    id: uid('log'),
    actor: u.name,
    action: 'PRO_SELF_PAYMENT',
    detail: `ผู้ซื้อชำระเงินสมัครสมาชิก Pro ผ่านระบบ (${paymentMethod}) ยอด ${amount} บาท เลขที่อ้างอิง ${ref}`,
    at: nowIso,
    is_sample: false,
  });

  saveState(state);
  return { ok: true, user: u, receipt };
}

/**
 * Crew Booking (BR-09: No Double-Booking + 24h Response Window) & Actual Weighing (BR-07)
 */
export function bookCrewForLot(farmerUser, { crewId, lotId, harvestDate }) {
  if (!farmerUser || (farmerUser.role !== 'farmer' && farmerUser.role !== 'admin')) {
    return { ok: false, error: 'เฉพาะฟาร์มหรือแอดมินเท่านั้นที่จองทีมคนงานได้' };
  }
  const state = getState();
  const crew = state.crews.find((c) => c.id === crewId);
  const lot = state.lots.find((l) => l.id === lotId);
  if (!crew || !lot) return { ok: false, error: 'ไม่พบข้อมูลทีมคนงานหรือล็อตกุ้ง' };

  const conflict = state.crewBookings.find(
    (b) => b.crewId === crewId && b.harvestDate === harvestDate && (b.status === 'Pending' || b.status === 'Accepted')
  );
  if (conflict) {
    return { ok: false, error: `ทีม ${crew.teamName} ถูกจองในวันที่ ${harvestDate} แล้ว (กันจองซ้อนวัน BR-09)` };
  }

  const now = Date.now();
  const timeoutHrs = state.systemSettings.crewResponseTimeoutHours ?? 24;
  const booking = {
    id: uid('cb'),
    crewId: crew.id,
    crewName: crew.teamName,
    lotId: lot.id,
    farmerId: farmerUser.id,
    farmerName: farmerUser.name,
    harvestDate,
    estimatedVolumeKg: lot.estimatedVolumeKg,
    rateAmount: crew.rateAmount,
    status: 'Pending',
    bookedAt: new Date(now).toISOString(),
    deadlineAt: new Date(now + timeoutHrs * 3600000).toISOString(),
    actualWeighing: null,
    is_sample: false,
  };

  state.crewBookings.unshift(booking);
  state.notifications.unshift({
    id: uid('noti'),
    role: 'crew_leader',
    message: `${farmerUser.name} จองทีม ${crew.teamName} วันที่ ${harvestDate} — กรุณาตอบรับภายใน ${timeoutHrs} ชม.`,
    at: new Date(now).toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, booking };
}

export function respondCrewBooking(crewUser, bookingId, decision) {
  const state = getState();
  const b = state.crewBookings.find((x) => x.id === bookingId);
  if (!b) return { ok: false, error: 'ไม่พบรายการจองทีมคนงาน' };
  b.status = decision === 'Accepted' ? 'Accepted' : 'Rejected';
  saveState(state);
  return { ok: true, booking: b };
}

export function recordHarvestActualWeighing(crewUser, bookingId, { actualWeighedKg, qualityNote }) {
  const state = getState();
  const b = state.crewBookings.find((x) => x.id === bookingId);
  if (!b) return { ok: false, error: 'ไม่พบงานจับกุ้ง' };

  const actualKg = Math.max(1, Number(actualWeighedKg));
  b.actualWeighing = {
    actualWeighedKg: actualKg,
    qualityNote: qualityNote || 'กุ้งสดเปลือกแข็ง ผ่านเช็กลิสต์คุณภาพ',
    recordedAt: new Date().toISOString(),
  };
  b.status = 'Completed';

  const lot = state.lots.find((l) => l.id === b.lotId);
  let shortfallAlert = null;
  if (lot) {
    lot.actualWeighedKg = actualKg;
    if (actualKg < lot.reservedKg) {
      shortfallAlert = `BR-07 แจ้งเตือน! ผลชั่งจริง (${actualKg.toLocaleString()} กก.) น้อยกว่ายอดจองรวม (${lot.reservedKg.toLocaleString()} กก.) ระบบแจ้งเตือนดีลที่เกี่ยวข้องแล้ว`;
      state.notifications.unshift({
        id: uid('noti'),
        role: 'farmer',
        message: shortfallAlert,
        at: new Date().toISOString(),
        is_sample: false,
      });
    }
  }

  saveState(state);
  return { ok: true, booking: b, shortfallAlert };
}

/**
 * Transport Provider: Submit Shipping Quote
 */
export function submitTransportQuote(providerUser, dealId, { quoteBaht, tempC }) {
  const state = getState();
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'ไม่พบดีล' };
  deal.transportQuoteBaht = Math.max(0, Number(quoteBaht));
  deal.transporterName = providerUser?.name || deal.transporterName;
  if (tempC !== undefined && tempC !== '') deal.recordedTempC = Number(tempC);
  deal.auditTrail.push({
    status: deal.status,
    actor: providerUser?.name || 'ผู้ขนส่งห้องเย็น',
    note: `เสนอราคาขนส่งจริง ${deal.transportQuoteBaht.toLocaleString()} บาท/เที่ยว`,
    at: new Date().toISOString(),
  });
  saveState(state);
  return { ok: true, deal };
}

/**
 * BR-16: 3-Part Review (Farm / Crew / Transport — ONLY on Completed deal, 1x per deal)
 */
export function submitDealThreePartReview(buyerUser, dealId, { farmScore, crewScore, transportScore, comment, photoDataUrl = '', photoSizeMB = '' }) {
  const state = getState();
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'ไม่พบดีล' };
  if (deal.status !== 'Completed') {
    return { ok: false, error: 'ให้คะแนนรีวิวได้เฉพาะดีลที่ปิดสำเร็จ (Completed) แล้วเท่านั้น (BR-16)' };
  }
  if (deal.reviewed) {
    return { ok: false, error: 'ดีลนี้ได้รับการรีวิวเรียบร้อยแล้ว' };
  }
  const rev = {
    id: uid('rev'),
    dealId: deal.id,
    buyerName: buyerUser?.name || deal.buyerName,
    farmScore: Math.min(5, Math.max(1, Number(farmScore || 5))),
    crewScore: Math.min(5, Math.max(1, Number(crewScore || 5))),
    transportScore: Math.min(5, Math.max(1, Number(transportScore || 5))),
    comment: String(comment || '').trim(),
    photoDataUrl: String(photoDataUrl || ''),
    photoSizeMB: String(photoSizeMB || ''),
    createdAt: new Date().toISOString(),
    is_sample: false,
  };
  deal.reviewed = true;
  state.reviews.unshift(rev);
  saveState(state);
  return { ok: true, review: rev };
}

/**
 * Admin: Approve Verified Farm, Toggle Buyer Pro, Add Province, Update Ref Prices & Cost Rates
 */
export function approveFarmVerification(adminUser, farmerId) {
  if (!adminUser || (adminUser.role !== 'admin' && adminUser.role !== 'super_admin')) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้น' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === farmerId);
  if (!u) return { ok: false, error: 'ไม่พบฟาร์ม' };
  u.verified = true;
  if (u.apdSubmission) u.apdSubmission.status = 'verified';
  state.lots.forEach((l) => {
    if (l.farmerId === farmerId) l.farmerVerified = true;
  });
  state.adminLogs.unshift({
    id: uid('log'),
    actor: adminUser.name,
    action: 'VERIFY_FARM',
    detail: `อนุมัติป้าย ฟาร์ม Verified (APD) ให้ ${u.name}`,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, user: u };
}

export function setBuyerProTier(adminUser, buyerId, tier) {
  if (!adminUser || (adminUser.role !== 'admin' && adminUser.role !== 'super_admin')) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้น' };
  }
  const state = getState();
  const u = state.users.find((x) => x.id === buyerId);
  if (!u) return { ok: false, error: 'ไม่พบบัญชีผู้ซื้อ' };
  const isFirstPromo = tier === 'pro' && !u.hasUsedProPromo;
  u.tier = tier;
  u.proRequestPending = false;
  if (tier === 'pro') {
    u.proMonthlyPrice = isFirstPromo
      ? state.systemSettings.proFirstMonthPromoPrice
      : state.systemSettings.proMonthlyPrice;
    u.hasUsedProPromo = true;
    u.proActivatedReal = true;
  }
  state.adminLogs.unshift({
    id: uid('log'),
    actor: adminUser.name,
    action: 'UPDATE_BUYER_TIER',
    detail: `ปรับสิทธิ์ ${u.name} เป็น ${tier.toUpperCase()} (${tier === 'pro' ? `${u.proMonthlyPrice} บ./เดือน` : 'Free'})`,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, user: u };
}

export function addProvince(adminUser, { nameTh, region, lat, lng }) {
  if (!adminUser || (adminUser.role !== 'admin' && adminUser.role !== 'super_admin')) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้น' };
  }
  const state = getState();
  const cleanName = String(nameTh || '').trim();
  if (!cleanName) return { ok: false, error: 'กรุณาระบุชื่อจังหวัด' };
  const prov = {
    id: uid('prov'),
    nameTh: cleanName,
    region: region || 'อื่นๆ',
    isPilot: false,
    lat: Number(lat || 13.75),
    lng: Number(lng || 100.5),
  };
  state.provinces.push(prov);
  state.adminLogs.unshift({
    id: uid('log'),
    actor: adminUser.name,
    action: 'ADD_PROVINCE',
    detail: `เพิ่มจังหวัด "${cleanName}" (${prov.region}) เข้าแพลตฟอร์มระดับประเทศ (FR-26)`,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, province: prov };
}

export function updateReferencePrice(adminUser, refId, newPrice) {
  if (!adminUser || (adminUser.role !== 'admin' && adminUser.role !== 'super_admin')) {
    return { ok: false, error: 'เฉพาะ Admin เท่านั้น' };
  }
  const state = getState();
  const ref = state.referencePrices.find((r) => r.id === refId);
  if (!ref) return { ok: false, error: 'ไม่พบรายการราคาอ้างอิง' };
  const oldPrice = ref.refPricePerKg;
  ref.refPricePerKg = Math.max(1, Number(newPrice));
  ref.date = new Date().toISOString().slice(0, 10);
  ref.history.push(ref.refPricePerKg);
  state.adminLogs.unshift({
    id: uid('log'),
    actor: adminUser.name,
    action: 'UPDATE_REF_PRICE',
    detail: `อัปเดตราคาอ้างอิง ${ref.sizeLabel}: ${oldPrice} → ${ref.refPricePerKg} บ./กก.`,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, ref };
}

/**
 * Super Admin: Update System Settings + Audit Log
 */
export function updateSystemSettings(superAdminUser, patch) {
  if (!superAdminUser || (superAdminUser.role !== 'super_admin' && superAdminUser.role !== 'admin')) {
    return { ok: false, error: 'เฉพาะ Admin / Super Admin เท่านั้นที่ตั้งค่าระบบได้' };
  }
  const state = getState();
  const before = JSON.stringify(state.systemSettings);
  state.systemSettings = {
    ...state.systemSettings,
    proMonthlyPrice: Math.max(1, Number(patch.proMonthlyPrice ?? state.systemSettings.proMonthlyPrice)),
    proFirstMonthPromoPrice: Math.max(1, Number(patch.proFirstMonthPromoPrice ?? state.systemSettings.proFirstMonthPromoPrice)),
    partnerTransportFeePerDeal: Math.max(0, Number(patch.partnerTransportFeePerDeal ?? state.systemSettings.partnerTransportFeePerDeal)),
    freeBuyerRfqQuotaPerMonth: Math.max(1, Number(patch.freeBuyerRfqQuotaPerMonth ?? state.systemSettings.freeBuyerRfqQuotaPerMonth)),
    crewResponseTimeoutHours: Math.max(1, Number(patch.crewResponseTimeoutHours ?? state.systemSettings.crewResponseTimeoutHours)),
    freshnessMaxTransitHours: Math.max(1, Number(patch.freshnessMaxTransitHours ?? state.systemSettings.freshnessMaxTransitHours)),
    freshnessTempMinC: Number(patch.freshnessTempMinC ?? state.systemSettings.freshnessTempMinC),
    freshnessTempMaxC: Number(patch.freshnessTempMaxC ?? state.systemSettings.freshnessTempMaxC),
    apdMandatoryEnabled: patch.apdMandatoryEnabled !== undefined ? Boolean(patch.apdMandatoryEnabled) : state.systemSettings.apdMandatoryEnabled,
  };
  state.adminLogs.unshift({
    id: uid('log'),
    actor: superAdminUser.name,
    action: 'UPDATE_SYSTEM_SETTINGS',
    detail: `ปรับตั้งค่าระบบ: Pro ${state.systemSettings.proMonthlyPrice} บ. (โปร ${state.systemSettings.proFirstMonthPromoPrice} บ.), ค่าขนส่งพันธมิตร ${state.systemSettings.partnerTransportFeePerDeal} บ./ดีล, เตือนความสด >${state.systemSettings.freshnessMaxTransitHours} ชม. / ${state.systemSettings.freshnessTempMinC}–${state.systemSettings.freshnessTempMaxC}°C, RFQ ฟรี ${state.systemSettings.freeBuyerRfqQuotaPerMonth} ครั้ง/เดือน`,
    before,
    at: new Date().toISOString(),
    is_sample: false,
  });
  saveState(state);
  return { ok: true, settings: state.systemSettings };
}

/**
 * BR-11 & BR-18: KPI & Business Dashboard (Strictly separates Real vs Sample!)
 */
export function computeKpiDashboard(state) {
  const calcGroup = (deals, users) => {
    const completed = deals.filter((d) => d.status === 'Completed');
    const gmv = completed.reduce((s, d) => s + (d.actualReceivedKg || d.volumeKg) * d.quotedPricePerKg, 0);
    // BR-11: Partner transport revenue = 150 ฿/completed deal ONLY when NOT farm_own!
    const partnerCompletedDeals = completed.filter((d) => d.transportMode !== 'farm_own');
    const transportRevenue = partnerCompletedDeals.length * (state.systemSettings.partnerTransportFeePerDeal ?? 150);
    const proBuyers = users.filter((u) => u.role === 'buyer' && u.tier === 'pro');
    const proRevenue = proBuyers.reduce((s, u) => s + Number(u.proMonthlyPrice || state.systemSettings.proMonthlyPrice), 0);
    return {
      totalDeals: deals.length,
      completedDeals: completed.length,
      gmv: round2(gmv),
      proBuyersCount: proBuyers.length,
      proRevenue: round2(proRevenue),
      partnerTransportDeals: partnerCompletedDeals.length,
      transportRevenue: round2(transportRevenue),
      totalPlatformRevenue: round2(proRevenue + transportRevenue),
    };
  };

  const realDeals = state.deals.filter((d) => !d.is_sample);
  const realUsers = state.users.filter((u) => !u.is_sample || u.proActivatedReal);
  const sampleDeals = state.deals.filter((d) => d.is_sample);
  const sampleUsers = state.users.filter((u) => u.is_sample);

  return {
    real: calcGroup(realDeals, realUsers),
    sample: calcGroup(sampleDeals, sampleUsers),
    targets: {
      year1Farms: 100,
      year1Buyers: 400,
      year1Pro: 60,
      year1DealsPerMonth: 30,
      pilotDeals: 8,
    },
  };
}

/**
 * Farmer / Admin: Update Farm Profile (name, district, province, monthlyCapacityKg, coldChainType, APD)
 * Synchronizes updated farm trust details to all lots owned by the farmer.
 */
export function updateFarmProfile(farmerUser, patch = {}) {
  if (!farmerUser || !['farmer', 'admin', 'super_admin'].includes(farmerUser.role)) {
    return { ok: false, error: 'เฉพาะบัญชีเกษตรกร/ฟาร์ม หรือแอดมินเท่านั้นที่แก้ไขโปรไฟล์ฟาร์มได้' };
  }
  const state = getState();
  const isAdminActor = farmerUser.role === 'admin' || farmerUser.role === 'super_admin';
  const targetId = isAdminActor && patch.farmerId ? patch.farmerId : farmerUser.id;
  const user = state.users.find((u) => u.id === targetId);
  if (!user) {
    return { ok: false, error: 'ไม่พบข้อมูลบัญชีฟาร์มที่ต้องการแก้ไข' };
  }
  // ล็อกบทบาทผู้ใช้ตั้งแต่สมัคร: ห้ามเปลี่ยน role ในภายหลัง
  if (patch.role !== undefined && patch.role !== user.role) {
    return { ok: false, error: 'ไม่สามารถเปลี่ยนบทบาทผู้ใช้งานได้หลังจากลงทะเบียนแล้ว' };
  }

  const nextName = patch.name !== undefined ? patch.name : patch.farmName;
  if (nextName !== undefined) {
    const cleanName = String(nextName || '').trim();
    if (!cleanName) return { ok: false, error: 'กรุณาระบุชื่อฟาร์ม' };
    user.name = cleanName;
  }

  if (patch.contactName !== undefined) {
    user.contactName = String(patch.contactName || '').trim();
  }
  if (patch.phone !== undefined) {
    user.phone = String(patch.phone || '').trim();
  }
  if (patch.lineId !== undefined) {
    user.lineId = String(patch.lineId || '').trim();
  }
  if (patch.district !== undefined) {
    user.district = String(patch.district || '').trim();
  }

  if (patch.provinceId !== undefined) {
    const cleanProvId = String(patch.provinceId || '').trim();
    if (cleanProvId) {
      user.provinceId = cleanProvId;
      user.province = String(patch.province || getProvinceName(state, cleanProvId)).trim();
    }
  } else if (patch.province !== undefined) {
    const cleanProvName = String(patch.province || '').trim();
    if (cleanProvName) {
      user.province = cleanProvName;
      const matchedProv = state.provinces.find((p) => p.nameTh === cleanProvName || p.id === cleanProvName);
      if (matchedProv) user.provinceId = matchedProv.id;
    }
  }

  if (patch.monthlyCapacityKg !== undefined && patch.monthlyCapacityKg !== '') {
    const parsedCap = Number(patch.monthlyCapacityKg);
    if (!Number.isFinite(parsedCap) || parsedCap < 0) {
      return { ok: false, error: 'กำลังการผลิตต่อเดือนต้องเป็นตัวเลขตั้งแต่ 0 กก. ขึ้นไป' };
    }
    user.monthlyCapacityKg = round2(parsedCap);
  }

  const nextColdChain = patch.coldChainType !== undefined ? patch.coldChainType : patch.defaultColdChainType;
  if (nextColdChain !== undefined) {
    user.coldChainType = normalizeColdChainType(nextColdChain);
  }

  const nextJsk = patch.jorsorkor13;
  const nextApd = patch.sampleApdNo !== undefined ? patch.sampleApdNo : patch.apdNo;
  if (nextJsk !== undefined || nextApd !== undefined) {
    const clean13 = nextJsk !== undefined ? String(nextJsk || '').replace(/\D/g, '') : (user.apdSubmission?.jorsorkor13 || '');
    if (nextJsk !== undefined && clean13 && clean13.length !== 13) {
      return { ok: false, error: 'เลข จสค. ต้องครบ 13 หลัก' };
    }
    user.apdSubmission = {
      ...(user.apdSubmission || {}),
      jorsorkor13: clean13,
      sampleApdNo: nextApd !== undefined ? String(nextApd || '').trim() : (user.apdSubmission?.sampleApdNo || ''),
      docRef: String(patch.docRef || user.apdSubmission?.docRef || 'อัปเดตเอกสารผ่านหน้าโปรไฟล์ฟาร์ม').trim(),
      status: user.verified ? 'verified' : (user.apdSubmission?.status || 'pending'),
      updatedAt: new Date().toISOString(),
    };
  }

  // Sync updated trust/location fields to all lots belonging to this farm
  for (const lot of state.lots) {
    if (lot.farmerId === user.id) {
      lot.farmerName = user.name;
      if (user.provinceId) lot.provinceId = user.provinceId;
      if (user.province) lot.province = user.province;
      if (user.district !== undefined) lot.district = user.district;
      if (user.monthlyCapacityKg !== undefined) lot.monthlyCapacityKg = user.monthlyCapacityKg;
      if (user.completedDealsCount !== undefined) lot.completedDealsCount = user.completedDealsCount;
      if (user.ratingAvg !== undefined) lot.ratingAvg = user.ratingAvg;
    }
  }

  saveState(state);
  return { ok: true, user, farm: user };
}

function normalizeSkillInput(rawSkills) {
  const list = Array.isArray(rawSkills)
    ? rawSkills
    : typeof rawSkills === 'string'
      ? rawSkills.split(/[,/|]+/)
      : [];

  const labels = [];
  const codes = [];

  for (const raw of list) {
    const token = String(raw || '').trim();
    if (!token) continue;
    const lower = token.toLowerCase();
    let matched = false;
    for (const def of CREW_SKILL_TASKS) {
      if (def.keywords.some((kw) => lower.includes(kw))) {
        if (!codes.includes(def.code)) codes.push(def.code);
        if (!labels.includes(def.labelTh)) labels.push(def.labelTh);
        matched = true;
      }
    }
    if (!matched && !labels.includes(token)) {
      labels.push(token);
    }
  }

  return { labels, codes };
}

function normalizeDistrictsInput(district, districts) {
  const result = [];
  const pushClean = (val) => {
    const clean = String(val || '').trim();
    if (clean && !result.includes(clean)) result.push(clean);
  };
  if (Array.isArray(districts)) {
    districts.forEach(pushClean);
  } else if (typeof districts === 'string') {
    districts.split(/[,/|]+/).forEach(pushClean);
  }
  if (typeof district === 'string') {
    district.split(/[,/|]+/).forEach(pushClean);
  }
  return result;
}

/**
 * Worker / Crew Team Self-Application ("สมัครงานทีมจับ-คัด-แพ็ก")
 * Immediately persists the new crew team into state.crews with skills, district, province, headcount & rate.
 */
export function submitWorkerApplication(payload = {}) {
  const teamName = String(payload.teamName || payload.name || '').trim();
  const leaderName = String(payload.leaderName || payload.contactName || teamName).trim();
  const phone = String(payload.phone || '').trim();

  if (!teamName) {
    return { ok: false, error: 'กรุณาระบุชื่อทีมหรือชื่อผู้สมัคร' };
  }
  if (!phone) {
    return { ok: false, error: 'กรุณาระบุเบอร์โทรศัพท์ติดต่อ' };
  }

  const { labels: skills, codes: skillCodes } = normalizeSkillInput(payload.skills ?? payload.tasks);
  if (skills.length === 0) {
    return { ok: false, error: 'กรุณาเลือกทักษะอย่างน้อย 1 ประเภท (จับกุ้ง / คัดไซซ์ / แพ็กสินค้า)' };
  }

  const state = getState();
  const provinceId = String(payload.provinceId || 'chachoengsao').trim() || 'chachoengsao';
  const province = String(payload.province || getProvinceName(state, provinceId)).trim();
  const districts = normalizeDistrictsInput(payload.district, payload.districts);
  if (districts.length === 0) {
    return { ok: false, error: 'กรุณาระบุอำเภอหรือพื้นที่ที่รับงาน' };
  }

  const headcount = Math.max(1, Math.round(Number(payload.headcount ?? payload.memberCount ?? 4) || 4));
  const rateType = ['pond_lump', 'daily', 'per_kg'].includes(payload.rateType)
    ? payload.rateType
    : 'daily';
  const defaultRate = rateType === 'pond_lump' ? 4500 : rateType === 'per_kg' ? 4 : 350;
  const parsedRate = Number(payload.rateAmount ?? payload.rate ?? defaultRate);
  const rateAmount = Number.isFinite(parsedRate) && parsedRate > 0 ? round2(parsedRate) : defaultRate;

  const autoRateLabel =
    rateType === 'pond_lump'
      ? `เหมาบ่อ ${rateAmount.toLocaleString()} บ./รอบ`
      : rateType === 'per_kg'
        ? `${rateAmount.toLocaleString()} บ./กก.`
        : `รายวัน ${rateAmount.toLocaleString()} บ./คน/วัน`;

  const today = new Date();
  const defaultDates = [1, 2, 3].map((offset) => {
    const d = new Date(today.getTime() + offset * 86400000);
    return d.toISOString().slice(0, 10);
  });

  const newCrew = {
    id: uid('crew'),
    leaderUserId: payload.leaderUserId || null,
    teamName,
    leaderName,
    phone,
    lineId: String(payload.lineId || '').trim(),
    skills,
    skillCodes,
    headcount,
    district: districts[0],
    districts,
    provinceId,
    province,
    rateType,
    rateAmount,
    rateLabel: String(payload.rateLabel || autoRateLabel).trim(),
    equipment: String(payload.equipment || 'อุปกรณ์มาตรฐานทีมจับ-คัด-แพ็ก').trim(),
    availableDates:
      Array.isArray(payload.availableDates) && payload.availableDates.length > 0
        ? payload.availableDates
        : defaultDates,
    verified: Boolean(payload.verified),
    ratingAvg: Number(payload.ratingAvg || 5.0),
    reviewCount: Number(payload.reviewCount || 0),
    appliedAt: new Date().toISOString(),
    is_sample: false,
  };

  if (!Array.isArray(state.crews)) state.crews = [];
  state.crews.unshift(newCrew);

  if (!Array.isArray(state.notifications)) state.notifications = [];
  state.notifications.unshift({
    id: uid('noti'),
    role: 'admin',
    type: 'worker_application',
    title: `มีทีมแรงงานสมัครใหม่: ${teamName}`,
    message: `${teamName} (${headcount} คน • ทักษะ: ${skills.join(', ')}) พื้นที่ อ.${districts.join(', ')} จ.${province} — เรท ${newCrew.rateLabel}`,
    read: false,
    at: newCrew.appliedAt,
    is_sample: false,
  });

  saveState(state);
  return { ok: true, crew: newCrew };
}

function crewMatchesTask(crew, taskFilter) {
  const clean = String(taskFilter || '').trim().toLowerCase();
  if (!clean || clean === 'all') return true;

  const skillText = [
    ...(Array.isArray(crew.skills) ? crew.skills : []),
    ...(Array.isArray(crew.skillCodes) ? crew.skillCodes : []),
  ]
    .join(' ')
    .toLowerCase();

  for (const def of CREW_SKILL_TASKS) {
    if (clean === def.code || def.keywords.some((kw) => clean.includes(kw))) {
      return def.keywords.some((kw) => skillText.includes(kw));
    }
  }
  return skillText.includes(clean);
}

/**
 * Search & filter registered worker crews by task (catching/sorting/packing), provinceId, and district.
 */
export function searchCrews(stateOrFilters, maybeFilters) {
  const hasState = stateOrFilters && typeof stateOrFilters === 'object' && Array.isArray(stateOrFilters.crews);
  const state = hasState ? stateOrFilters : getState();
  const filters = hasState ? (maybeFilters || {}) : (stateOrFilters || {});

  const { task = 'all', provinceId = 'all', district = '', search = '' } = filters;
  const cleanProv = String(provinceId || '').trim().toLowerCase();
  const cleanDistrict = String(district || '').trim().toLowerCase();
  const cleanSearch = String(search || '').trim().toLowerCase();

  const crews = Array.isArray(state.crews) ? state.crews : [];

  return crews
    .filter((crew) => {
      if (!crewMatchesTask(crew, task)) return false;

      if (cleanProv && cleanProv !== 'all') {
        const crewProvId = String(crew.provinceId || '').trim().toLowerCase();
        const crewProvName = String(crew.province || getProvinceName(state, crew.provinceId) || '').trim().toLowerCase();
        const targetProvName = String(getProvinceName(state, cleanProv) || '').trim().toLowerCase();
        if (crewProvId !== cleanProv && crewProvName !== cleanProv && crewProvName !== targetProvName) {
          return false;
        }
      }

      if (cleanDistrict && cleanDistrict !== 'all') {
        const districtHaystack = [
          crew.district || '',
          ...(Array.isArray(crew.districts) ? crew.districts : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!districtHaystack.includes(cleanDistrict)) return false;
      }

      if (cleanSearch) {
        const haystack = [
          crew.teamName,
          crew.leaderName,
          crew.district,
          ...(Array.isArray(crew.districts) ? crew.districts : []),
          crew.province || getProvinceName(state, crew.provinceId),
          ...(Array.isArray(crew.skills) ? crew.skills : []),
          crew.equipment,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(cleanSearch)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (Boolean(b.verified) !== Boolean(a.verified)) return Number(Boolean(b.verified)) - Number(Boolean(a.verified));
      return Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0);
    });
}
