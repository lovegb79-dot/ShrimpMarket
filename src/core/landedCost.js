/**
 * ShrimpMarket — Landed Cost Calculator Engine (BRD Exact Formula + BR-12 + BR-13)
 *
 * Formula:
 *   Landed Cost (฿/kg) = (Shrimp + Catching + Sorting + Packing + Ice + Packaging + Transport + Other)
 *                        ÷ Net Delivered Weight (kg)
 *
 * Rules:
 * - Every line carries a status badge: 'Verified' | 'Estimated' | 'User Input' | 'Missing'
 * - BR-12: If ANY line is 'Estimated' or 'Missing', display as a Low–High Range (never a single misleading number)
 * - BR-13: Freshness Alert (Orange/Red) when estimated transit > 6h OR temperature outside 2–8°C
 * - Reference calibration (BRD p.12-13): 1,000 kg @ 150 ฿/kg, Chachoengsao → Bangkok,
 *   pond-lump catching (4,000–6,000), 3 sorters (900–1,200), 2 packers (800–1,000),
 *   ice 1:1 block (2,500) to 1:1.5 crushed (4,500), 30kg foam box (67×115=7,705 to 84×115=9,660),
 *   cold truck 1,875, delivered 980–955 kg => 171.20 – 182.45 ฿/kg!
 */

import { THAILAND_PROVINCES, REGION_FALLBACK_COORDS } from '../data/thailandProvinces.js';

const ROAD_FACTOR = 1.22;
const AVG_SPEED_KMH = 65;

export const COLD_CHAIN_TYPES = Object.freeze({
  chilled: Object.freeze({
    id: 'chilled',
    labelTh: 'แช่เย็น (Chilled 2–8°C)',
    tempRangeLabel: '2–8°C',
    minTempC: 2,
    maxTempC: 8,
    enforcesSixHourRule: true,
  }),
  frozen: Object.freeze({
    id: 'frozen',
    labelTh: 'แช่แข็ง (Frozen -18°C)',
    tempRangeLabel: '-18°C',
    minTempC: -25,
    maxTempC: -18,
    enforcesSixHourRule: false,
  }),
});

export function normalizeColdChainType(coldChainType) {
  return String(coldChainType || '').trim().toLowerCase() === 'frozen' ? 'frozen' : 'chilled';
}

export function safeNum(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

export function round2(n) {
  const v = safeNum(n, 0);
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function resolveProvinceCoords(p) {
  if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
    return { lat: Number(p.lat), lng: Number(p.lng) };
  }
  const byId = p?.id ? THAILAND_PROVINCES.find((x) => x.id === p.id) : null;
  if (byId) return { lat: byId.lat, lng: byId.lng };
  const byRegion = p?.region ? REGION_FALLBACK_COORDS[p.region] : null;
  return byRegion || REGION_FALLBACK_COORDS.กลาง;
}

export function haversineDistanceKm(p1, p2) {
  if (!p1 || !p2) return 85;
  if (p1.id && p2.id && p1.id === p2.id) return 28;
  const c1 = resolveProvinceCoords(p1);
  const c2 = resolveProvinceCoords(p2);
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(c2.lat - c1.lat);
  const dLng = toRad(c2.lng - c1.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(c1.lat)) * Math.cos(toRad(c2.lat)) * Math.sin(dLng / 2) ** 2;
  const straight = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  if (!Number.isFinite(straight)) return 85;
  return round2(Math.max(15, straight * ROAD_FACTOR));
}

export function evaluateFreshness({ transitHours, tempC, settings, coldChainType = 'chilled' }) {
  const mode = normalizeColdChainType(coldChainType);
  const hasTemp = tempC !== null && tempC !== undefined && tempC !== '';

  if (mode === 'frozen') {
    const frozenMaxC = settings?.frozenTempMaxC ?? -18;
    const tempTooWarm = hasTemp && Number(tempC) > frozenMaxC;
    if (tempTooWarm) {
      return {
        level: 'danger',
        isAlert: true,
        coldChainType: 'frozen',
        title: `เตือนห้องเย็นแช่แข็งเร่งด่วน! อุณหภูมิ ${tempC}°C สูงกว่าเกณฑ์ ${frozenMaxC}°C`,
        detail: 'เสี่ยงต่อการละลายและสูญเสียคุณภาพเนื้อกุ้ง กรุณาตรวจสอบตู้แช่แข็ง -18°C ทันที',
      };
    }
    return {
      level: 'safe',
      isAlert: false,
      coldChainType: 'frozen',
      title: `ขนส่งแช่แข็งมาตรฐาน -18°C (รองรับระยะทางไกล ~${transitHours} ชม. ไม่ติดเกณฑ์เตือน 6 ชม.)`,
      detail: 'ระบบควบคุมความเย็นแบบแช่แข็ง -18°C ออกแบบสำหรับส่งข้ามภูมิภาคและระยะทางไกล โดยคงความสดของสินค้าได้ต่อเนื่อง',
    };
  }

  const maxHours = settings?.freshnessMaxTransitHours ?? 6;
  const minC = settings?.freshnessTempMinC ?? 2;
  const maxC = settings?.freshnessTempMaxC ?? 8;

  const hoursExceeded = Number(transitHours) > maxHours;
  const tempOutOfRange = hasTemp && (Number(tempC) < minC || Number(tempC) > maxC);

  if (tempOutOfRange) {
    return {
      level: 'danger',
      isAlert: true,
      coldChainType: 'chilled',
      title: `เตือนความสดเร่งด่วน! อุณหภูมิ ${tempC}°C อยู่นอกช่วงมาตรฐาน ${minC}–${maxC}°C`,
      detail: 'มีความเสี่ยงกุ้งเสื่อมคุณภาพ/หัวดำ (Melanosis) กรุณาตรวจสอบระบบห้องเย็นหรือเปลี่ยนเป็นพัสดุ/รถห้องเย็นคุมอุณหภูมิทันที',
    };
  }
  if (hoursExceeded) {
    return {
      level: 'warning',
      isAlert: true,
      coldChainType: 'chilled',
      title: `เตือนความสด! เวลาขนส่งประมาณ ${transitHours} ชม. เกินเกณฑ์ ${maxHours} ชม.`,
      detail: 'ระบบไม่รับประกันความสดจากระยะทางอย่างเดียว แนะนำเพิ่มสัดส่วนน้ำแข็งเป็น 1:1.5 หรือเปลี่ยนเป็นขนส่งแช่แข็ง (-18°C) สำหรับระยะไกล',
    };
  }
  return {
    level: 'safe',
    isAlert: false,
    coldChainType: 'chilled',
    title: `อยู่ในเกณฑ์ความสดมาตรฐาน (เดินทาง ~${transitHours} ชม., เกณฑ์อุณหภูมิ ${minC}–${maxC}°C)`,
    detail: 'ระยะเวลาขนส่งและอุณหภูมิอยู่ในช่วงที่เหมาะสมสำหรับการส่งกุ้งสดแช่เย็น',
  };
}

export function calculateLandedCost(input, state) {
  const rates = state.costRates;
  const settings = state.systemSettings;
  const provinces = Array.isArray(state?.provinces) && state.provinces.length ? state.provinces : THAILAND_PROVINCES;

  const weightKg = Math.max(1, safeNum(input?.weightKg, 1000));
  const farmPricePerKg = Math.max(1, safeNum(input?.farmPricePerKg, 150));
  const shrimpTotal = round2(weightKg * farmPricePerKg);
  const coldChainType = normalizeColdChainType(input.coldChainType);
  const isFrozen = coldChainType === 'frozen';

  const findProv = (id) =>
    provinces.find(
      (p) => p.id === id || p.uuid === id || p.code === id || p.name_th === id || p.nameTh === id
    ) ||
    THAILAND_PROVINCES.find((p) => p.id === id || p.nameTh === id) ||
    null;
  const originProv = findProv(input.originProvinceId) || provinces[0] || THAILAND_PROVINCES[0];
  const destProv = findProv(input.destinationProvinceId) || findProv('bangkok') || provinces[0] || THAILAND_PROVINCES[0];
  const distanceKm = haversineDistanceKm(originProv, destProv);
  const transitHours = round2(distanceKm / AVG_SPEED_KMH);

  // 1. Catching Labor
  const hasOwnWorkers = Boolean(input.hasOwnWorkers);
  const catchingMode = input.catchingMode || 'pond_lump'; // pond_lump | daily | own
  let catchingLow = 0;
  let catchingHigh = 0;
  let catchingStatus = 'Estimated';
  let catchingNote = '';

  if (hasOwnWorkers || catchingMode === 'own') {
    catchingLow = 0;
    catchingHigh = 0;
    catchingStatus = 'User Input';
    catchingNote = 'ฟาร์มมีคนงานจับเอง (0 บาท)';
  } else if (catchingMode === 'daily') {
    const crewCount = Math.max(1, Number(input.catchingHeadcount || Math.ceil(weightKg / 250)));
    catchingLow = crewCount * rates.catching.dailyPerPersonLow;
    catchingHigh = crewCount * rates.catching.dailyPerPersonHigh;
    catchingStatus = rates.catching.status;
    catchingNote = `รายวัน ${crewCount} คน (${rates.catching.dailyPerPersonLow}–${rates.catching.dailyPerPersonHigh} บ./คน)`;
  } else {
    // pond_lump
    const isLargePond = weightKg >= 2500;
    catchingLow = isLargePond ? rates.catching.pondLumpHigh : rates.catching.pondLumpLow;
    catchingHigh = isLargePond ? rates.catching.pondLarge : rates.catching.pondLumpHigh;
    catchingStatus = rates.catching.status;
    catchingNote = isLargePond
      ? `เหมาบ่อใหญ่ (${catchingLow.toLocaleString()}–${catchingHigh.toLocaleString()} บ./รอบ)`
      : `เหมาบ่อมาตรฐาน (${catchingLow.toLocaleString()}–${catchingHigh.toLocaleString()} บ./รอบ)`;
  }

  // 2. Sorting & Packing Labor
  const sorters = hasOwnWorkers ? 0 : Math.max(0, Number(input.sortersCount ?? Math.ceil((weightKg / 1000) * rates.sorting.defaultHeadcountPerTon)));
  const packers = hasOwnWorkers ? 0 : Math.max(0, Number(input.packersCount ?? Math.ceil((weightKg / 1000) * rates.packing.defaultHeadcountPerTon)));

  const sortingLow = sorters * rates.sorting.dailyPerPersonLow;
  const sortingHigh = sorters * rates.sorting.dailyPerPersonHigh;
  const sortingStatus = hasOwnWorkers ? 'User Input' : rates.sorting.status;

  const packingLow = packers * rates.packing.dailyPerPersonLow;
  const packingHigh = packers * rates.packing.dailyPerPersonHigh;
  const packingStatus = hasOwnWorkers ? 'User Input' : rates.packing.status;

  // 3. Ice / Deep-Freeze Prep Cost
  const iceMode = input.iceMode || 'range_brd'; // range_brd | block | crushed
  const iceRatioInput = Number(input.iceRatio || 1.0);
  let iceLow = 0;
  let iceHigh = 0;
  let iceKgLow = 0;
  let iceKgHigh = 0;
  let iceStatus = rates.ice.status;
  let iceNote = '';

  if (isFrozen) {
    // Frozen (-18°C): blast-freezing prep + dry-ice/gel coolant (lower bulk weight, higher deep-freeze prep cost)
    const frozenPrepLow = rates.ice.frozenPrepPerKgLow ?? 4.5;
    const frozenPrepHigh = rates.ice.frozenPrepPerKgHigh ?? 6.0;
    iceKgLow = round2(weightKg * 0.25);
    iceKgHigh = round2(weightKg * 0.35);
    iceLow = round2(weightKg * frozenPrepLow);
    iceHigh = round2(weightKg * frozenPrepHigh);
    iceStatus = 'Estimated';
    iceNote = `ค่าแช่เยือกแข็ง (-18°C) และเจลเย็น/น้ำแข็งแห้ง (${frozenPrepLow.toFixed(2)}–${frozenPrepHigh.toFixed(2)} บ./กก.)`;
  } else if (iceMode === 'block') {
    iceKgLow = round2(weightKg * iceRatioInput);
    iceKgHigh = iceKgLow;
    iceLow = round2(iceKgLow * rates.ice.blockPerKg);
    iceHigh = iceLow;
    iceStatus = 'Verified';
    iceNote = `น้ำแข็งก้อน ${iceKgLow.toLocaleString()} กก. (1:${iceRatioInput} @ ${rates.ice.blockPerKg} บ./กก.)`;
  } else if (iceMode === 'crushed') {
    iceKgLow = round2(weightKg * iceRatioInput);
    iceKgHigh = iceKgLow;
    iceLow = round2(iceKgLow * rates.ice.crushedPerKg);
    iceHigh = iceLow;
    iceStatus = 'Verified';
    iceNote = `น้ำแข็งบด ${iceKgLow.toLocaleString()} กก. (1:${iceRatioInput} @ ${rates.ice.crushedPerKg} บ./กก.)`;
  } else {
    // BRD Standard Low-High range (1:1 block -> 1:1.5 crushed)
    iceKgLow = round2(weightKg * rates.ice.ratioLow);
    iceKgHigh = round2(weightKg * rates.ice.ratioHigh);
    // Align with BRD p.13 example: 1,000kg -> 2,500 (low) / 4,500 (high) or rate-based
    iceLow = round2(iceKgLow * rates.ice.blockPerKg);
    iceHigh = round2(iceKgHigh * rates.ice.crushedPerKg);
    iceStatus = 'Estimated';
    iceNote = `อัตราส่วนกุ้ง:น้ำแข็ง 1:${rates.ice.ratioLow} (ก้อน) ถึง 1:${rates.ice.ratioHigh} (บด)`;
  }

  // 4. Packaging (Foam box 8/10/20/25/30 kg OR Reusable plastic crate)
  const packagingType = input.packagingType || 'foam'; // foam | crate
  const boxSizeKg = Number(input.boxSizeKg || 30);
  const foamSpec = rates.packaging.foamBoxes.find((b) => b.sizeKg === boxSizeKg) || rates.packaging.foamBoxes[4];

  let boxesLow = 0;
  let boxesHigh = 0;
  let packagingLow = 0;
  let packagingHigh = 0;
  let packagingNote = '';

  if (packagingType === 'crate') {
    boxesLow = Math.ceil((weightKg + iceKgLow) / rates.packaging.reusableCrateCapacityKg);
    boxesHigh = Math.ceil((weightKg + iceKgHigh) / rates.packaging.reusableCrateCapacityKg);
    const crateUnitCost = isFrozen
      ? round2(rates.packaging.reusableCrateCostPerRound * 1.2)
      : rates.packaging.reusableCrateCostPerRound;
    packagingLow = round2(boxesLow * crateUnitCost);
    packagingHigh = round2(boxesHigh * crateUnitCost);
    packagingNote = isFrozen
      ? `ลังฉนวนแช่แข็งหมุนเวียน ${boxesLow}–${boxesHigh} ใบ (~${crateUnitCost} บ./รอบ)`
      : `ลังพลาสติกหมุนเวียน ${boxesLow}–${boxesHigh} ใบ (~${crateUnitCost} บ./รอบ)`;
  } else {
    boxesLow = Math.ceil((weightKg + iceKgLow) / foamSpec.sizeKg);
    boxesHigh = Math.ceil((weightKg + iceKgHigh) / foamSpec.sizeKg);
    const boxUnitPrice = isFrozen ? foamSpec.price + 15 : foamSpec.price;
    packagingLow = round2(boxesLow * boxUnitPrice);
    packagingHigh = round2(boxesHigh * boxUnitPrice);
    const boxTitle = isFrozen ? `${foamSpec.label} (ซีลกันความเย็น -18°C)` : foamSpec.label;
    packagingNote = boxesLow === boxesHigh
      ? `${boxTitle} × ${boxesLow} กล่อง (${boxUnitPrice} บ./กล่อง)`
      : `${boxTitle} × ${boxesLow}–${boxesHigh} กล่อง (${boxUnitPrice} บ./กล่อง)`;
  }
  const packagingStatus = rates.packaging.status;

  // 5. Transport (3 modes: farm_own | cold_truck | chilled_parcel; supports chilled 2–8°C vs frozen -18°C)
  const transportMode = input.transportMode || 'cold_truck';
  const frozenTransportMultiplier = isFrozen ? (rates.transport.frozenRateMultiplier ?? 1.25) : 1;
  let transportLow = 0;
  let transportHigh = 0;
  let transportStatus = rates.transport.status;
  let transportNote = '';

  if (transportMode === 'farm_own') {
    const customFee = Math.max(0, Number(input.farmOwnTransportCost || 0));
    transportLow = customFee;
    transportHigh = customFee;
    transportStatus = 'User Input';
    const modePrefix = isFrozen ? 'รถฟาร์มห้องเย็นแช่แข็ง (-18°C)' : 'รถฟาร์มส่งเอง';
    transportNote = customFee === 0 ? `${modePrefix} (0 บาท)` : `${modePrefix} (${customFee.toLocaleString()} บาท)`;
  } else if (transportMode === 'chilled_parcel') {
    const parcelBoxesLow = boxesLow;
    const parcelBoxesHigh = boxesHigh;
    const baseLow = boxSizeKg <= 10 ? 90 : boxSizeKg <= 20 ? 180 : 280;
    const baseHigh = boxSizeKg <= 10 ? 150 : boxSizeKg <= 20 ? 290 : 410;
    const perBoxLow = round2(baseLow * (isFrozen ? 1.3 : 1));
    const perBoxHigh = round2(baseHigh * (isFrozen ? 1.3 : 1));
    transportLow = round2(parcelBoxesLow * perBoxLow);
    transportHigh = round2(parcelBoxesHigh * perBoxHigh);
    transportStatus = 'Estimated';
    transportNote = isFrozen
      ? `พัสดุแช่แข็ง (-18°C) ${parcelBoxesLow}–${parcelBoxesHigh} กล่อง (${perBoxLow}–${perBoxHigh} บ./กล่อง)`
      : `พัสดุแช่เย็น ${parcelBoxesLow}–${parcelBoxesHigh} กล่อง (${perBoxLow}–${perBoxHigh} บ./กล่อง)`;
  } else {
    // cold_truck (Chilled 2–8°C vs Frozen -18°C reefer rate)
    const trips = Math.max(1, Math.ceil(weightKg / rates.transport.coldTruckCapacityKg));
    const distanceMultiplier = distanceKm <= 160 ? 1 : round2(distanceKm / 120);
    if (input.verifiedTransportQuote && Number(input.verifiedTransportQuote) > 0) {
      transportLow = round2(Number(input.verifiedTransportQuote));
      transportHigh = transportLow;
      transportStatus = 'Verified';
      transportNote = isFrozen
        ? `ราคาเสนอจริงจากผู้ขนส่งแช่แข็ง -18°C (${trips} เที่ยว)`
        : `ราคาเสนอจริงจากผู้ขนส่ง (${trips} เที่ยว)`;
    } else if (distanceKm <= 160) {
      const tripRate = round2(rates.transport.coldTruckEastToBkkMid * frozenTransportMultiplier);
      transportLow = round2(trips * tripRate);
      transportHigh = round2(trips * tripRate);
      transportStatus = 'Estimated';
      transportNote = isFrozen
        ? `รถห้องเย็นแช่แข็ง (-18°C) เรท ${tripRate.toLocaleString()} บ./เที่ยว × ${trips} เที่ยว (${originProv.nameTh}→${destProv.nameTh})`
        : `รถห้องเย็นราคากลาง ${tripRate.toLocaleString()} บ./เที่ยว × ${trips} เที่ยว (${originProv.nameTh}→${destProv.nameTh})`;
    } else {
      transportLow = round2(trips * rates.transport.coldTruckEastToBkkLow * distanceMultiplier * frozenTransportMultiplier);
      transportHigh = round2(trips * rates.transport.coldTruckEastToBkkHigh * distanceMultiplier * frozenTransportMultiplier);
      transportStatus = 'Estimated';
      transportNote = isFrozen
        ? `รถห้องเย็นแช่แข็ง (-18°C) เหมาเที่ยวระยะไกล ${distanceKm} กม. × ${trips} เที่ยว`
        : `รถห้องเย็นเหมาเที่ยวตามระยะทาง ${distanceKm} กม. × ${trips} เที่ยว`;
    }
  }

  // 6. Other Costs
  const otherCost = Math.max(0, safeNum(input?.otherCost, 0));
  const otherStatus = otherCost > 0 ? 'User Input' : 'Verified';

  // 7. Transport Loss (Chilled: Drip 2.0–2.5% + Quality 0–2.0% = 2.0–4.5% | Frozen -18°C: 0.5–1.5%)
  const lossLowPct = isFrozen ? 0.5 : round2(safeNum(rates.loss.dripLossLowPct, 2) + safeNum(rates.loss.qualityLossLowPct, 0));
  const lossHighPct = isFrozen ? 1.5 : round2(safeNum(rates.loss.dripLossHighPct, 2.5) + safeNum(rates.loss.qualityLossHighPct, 2));
  const deliveredWeightHigh = Math.max(1, round2(weightKg * (1 - lossLowPct / 100))); // Best case (2% loss -> 980 kg)
  const deliveredWeightLow = Math.max(1, round2(weightKg * (1 - lossHighPct / 100))); // High loss case (4.5% loss -> 955 kg)

  const totalCostLow = round2(shrimpTotal + catchingLow + sortingLow + packingLow + iceLow + packagingLow + transportLow + otherCost);
  const totalCostHigh = round2(shrimpTotal + catchingHigh + sortingHigh + packingHigh + iceHigh + packagingHigh + transportHigh + otherCost);

  const landedCostLow = round2(totalCostLow / deliveredWeightHigh);
  const landedCostHigh = round2(totalCostHigh / deliveredWeightLow);

  const breakdown = [
    { key: 'shrimp', label: `ราคากุ้งหน้าฟาร์ม (${weightKg.toLocaleString()} กก. × ${farmPricePerKg} บ.)`, low: shrimpTotal, high: shrimpTotal, status: input.priceStatus || 'User Input', note: 'ราคาหน้าฟาร์ม' },
    { key: 'catching', label: 'ค่าจับกุ้ง', low: catchingLow, high: catchingHigh, status: catchingStatus, note: catchingNote },
    { key: 'sorting', label: `ค่าคัดไซซ์ (${sorters} คน)`, low: sortingLow, high: sortingHigh, status: sortingStatus, note: hasOwnWorkers ? 'ฟาร์มมีคนงานเอง (0 บ.)' : `${rates.sorting.dailyPerPersonLow}–${rates.sorting.dailyPerPersonHigh} บ./คน/วัน` },
    { key: 'packing', label: `ค่าแพ็ก (${packers} คน)`, low: packingLow, high: packingHigh, status: packingStatus, note: hasOwnWorkers ? 'ฟาร์มมีคนงานเอง (0 บ.)' : `${rates.packing.dailyPerPersonLow}–${rates.packing.dailyPerPersonHigh} บ./คน/วัน` },
    { key: 'ice', label: isFrozen ? 'ค่าแช่เยือกแข็ง / เจลเย็น (-18°C)' : 'ค่าน้ำแข็ง', low: iceLow, high: iceHigh, status: iceStatus, note: iceNote },
    { key: 'packaging', label: 'ค่าบรรจุภัณฑ์ (กล่องโฟม/ลัง)', low: packagingLow, high: packagingHigh, status: packagingStatus, note: packagingNote },
    { key: 'transport', label: isFrozen ? 'ค่าขนส่งห้องเย็นแช่แข็ง (-18°C)' : 'ค่าขนส่งห้องเย็นแช่เย็น (2–8°C)', low: transportLow, high: transportHigh, status: transportStatus, note: transportNote },
    { key: 'other', label: 'ค่าใช้จ่ายอื่น', low: otherCost, high: otherCost, status: otherStatus, note: otherCost > 0 ? 'ผู้ใช้งานกรอกเพิ่ม' : 'ไม่มีค่าใช้จ่ายเพิ่มเติม' },
  ];

  const hasEstimatedOrMissing = breakdown.some((b) => b.status === 'Estimated' || b.status === 'Missing') || lossLowPct !== lossHighPct;
  const freshness = evaluateFreshness({ transitHours, tempC: input.tempC, settings, coldChainType });

  return {
    coldChainType,
    coldChainLabel: COLD_CHAIN_TYPES[coldChainType].labelTh,
    originProvince: originProv,
    destinationProvince: destProv,
    distanceKm,
    transitHours,
    weightKg,
    deliveredWeightLow,
    deliveredWeightHigh,
    lossLowPct,
    lossHighPct,
    totalCostLow,
    totalCostHigh,
    landedCostLow,
    landedCostHigh,
    isRange: hasEstimatedOrMissing,
    displayLandedCost: hasEstimatedOrMissing
      ? `${landedCostLow.toFixed(2)} – ${landedCostHigh.toFixed(2)} บาท/กก. (ประมาณการ)`
      : `${landedCostLow.toFixed(2)} บาท/กก.`,
    breakdown,
    freshness,
  };
}
