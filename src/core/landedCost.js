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

const ROAD_FACTOR = 1.22;
const AVG_SPEED_KMH = 65;

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function haversineDistanceKm(p1, p2) {
  if (!p1 || !p2) return 85;
  if (p1.id && p2.id && p1.id === p2.id) return 28;
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * Math.sin(dLng / 2) ** 2;
  const straight = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return round2(Math.max(15, straight * ROAD_FACTOR));
}

export function evaluateFreshness({ transitHours, tempC, settings }) {
  const maxHours = settings?.freshnessMaxTransitHours ?? 6;
  const minC = settings?.freshnessTempMinC ?? 2;
  const maxC = settings?.freshnessTempMaxC ?? 8;

  const hoursExceeded = Number(transitHours) > maxHours;
  const hasTemp = tempC !== null && tempC !== undefined && tempC !== '';
  const tempOutOfRange = hasTemp && (Number(tempC) < minC || Number(tempC) > maxC);

  if (tempOutOfRange) {
    return {
      level: 'danger',
      isAlert: true,
      title: `เตือนความสดเร่งด่วน! อุณหภูมิ ${tempC}°C อยู่นอกช่วงมาตรฐาน ${minC}–${maxC}°C`,
      detail: 'มีความเสี่ยงกุ้งเสื่อมคุณภาพ/หัวดำ (Melanosis) กรุณาตรวจสอบระบบห้องเย็นหรือเปลี่ยนเป็นพัสดุ/รถห้องเย็นคุมอุณหภูมิทันที',
    };
  }
  if (hoursExceeded) {
    return {
      level: 'warning',
      isAlert: true,
      title: `เตือนความสด! เวลาขนส่งประมาณ ${transitHours} ชม. เกินเกณฑ์ ${maxHours} ชม.`,
      detail: 'ระบบไม่รับประกันความสดจากระยะทางอย่างเดียว แนะนำเพิ่มสัดส่วนน้ำแข็งเป็น 1:1.5 และใช้รถห้องเย็นคุมอุณหภูมิ 2–8°C',
    };
  }
  return {
    level: 'safe',
    isAlert: false,
    title: `อยู่ในเกณฑ์ความสดมาตรฐาน (เดินทาง ~${transitHours} ชม., เกณฑ์อุณหภูมิ ${minC}–${maxC}°C)`,
    detail: 'ระยะเวลาขนส่งและอุณหภูมิอยู่ในช่วงที่เหมาะสมสำหรับการส่งกุ้งสดแช่เย็น',
  };
}

export function calculateLandedCost(input, state) {
  const rates = state.costRates;
  const settings = state.systemSettings;
  const provinces = state.provinces;

  const weightKg = Math.max(1, Number(input.weightKg || 1000));
  const farmPricePerKg = Math.max(1, Number(input.farmPricePerKg || 150));
  const shrimpTotal = round2(weightKg * farmPricePerKg);

  const originProv = provinces.find((p) => p.id === input.originProvinceId) || provinces[0];
  const destProv = provinces.find((p) => p.id === input.destinationProvinceId) || provinces.find((p) => p.id === 'bangkok') || provinces[0];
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

  // 3. Ice Cost (1:1 block to 1:1.5 crushed unless user specifies exact type/ratio)
  const iceMode = input.iceMode || 'range_brd'; // range_brd | block | crushed
  const iceRatioInput = Number(input.iceRatio || 1.0);
  let iceLow = 0;
  let iceHigh = 0;
  let iceKgLow = 0;
  let iceKgHigh = 0;
  let iceStatus = rates.ice.status;
  let iceNote = '';

  if (iceMode === 'block') {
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
    packagingLow = round2(boxesLow * rates.packaging.reusableCrateCostPerRound);
    packagingHigh = round2(boxesHigh * rates.packaging.reusableCrateCostPerRound);
    packagingNote = `ลังพลาสติกหมุนเวียน ${boxesLow}–${boxesHigh} ใบ (~${rates.packaging.reusableCrateCostPerRound} บ./รอบ)`;
  } else {
    boxesLow = Math.ceil((weightKg + iceKgLow) / foamSpec.sizeKg);
    boxesHigh = Math.ceil((weightKg + iceKgHigh) / foamSpec.sizeKg);
    packagingLow = round2(boxesLow * foamSpec.price);
    packagingHigh = round2(boxesHigh * foamSpec.price);
    packagingNote = boxesLow === boxesHigh
      ? `${foamSpec.label} × ${boxesLow} กล่อง (${foamSpec.price} บ./กล่อง)`
      : `${foamSpec.label} × ${boxesLow}–${boxesHigh} กล่อง (${foamSpec.price} บ./กล่อง)`;
  }
  const packagingStatus = rates.packaging.status;

  // 5. Transport (3 modes: farm_own | cold_truck | chilled_parcel)
  const transportMode = input.transportMode || 'cold_truck';
  let transportLow = 0;
  let transportHigh = 0;
  let transportStatus = rates.transport.status;
  let transportNote = '';

  if (transportMode === 'farm_own') {
    const customFee = Math.max(0, Number(input.farmOwnTransportCost || 0));
    transportLow = customFee;
    transportHigh = customFee;
    transportStatus = 'User Input';
    transportNote = customFee === 0 ? 'รถฟาร์มส่งเอง (0 บาท)' : `รถฟาร์มส่งเอง (${customFee.toLocaleString()} บาท)`;
  } else if (transportMode === 'chilled_parcel') {
    const parcelBoxesLow = boxesLow;
    const parcelBoxesHigh = boxesHigh;
    const perBoxLow = boxSizeKg <= 10 ? 90 : boxSizeKg <= 20 ? 180 : 280;
    const perBoxHigh = boxSizeKg <= 10 ? 150 : boxSizeKg <= 20 ? 290 : 410;
    transportLow = round2(parcelBoxesLow * perBoxLow);
    transportHigh = round2(parcelBoxesHigh * perBoxHigh);
    transportStatus = 'Estimated';
    transportNote = `พัสดุแช่เย็น ${parcelBoxesLow}–${parcelBoxesHigh} กล่อง (${perBoxLow}–${perBoxHigh} บ./กล่อง)`;
  } else {
    // cold_truck
    const trips = Math.max(1, Math.ceil(weightKg / rates.transport.coldTruckCapacityKg));
    const distanceMultiplier = distanceKm <= 160 ? 1 : round2(distanceKm / 120);
    if (input.verifiedTransportQuote && Number(input.verifiedTransportQuote) > 0) {
      transportLow = round2(Number(input.verifiedTransportQuote));
      transportHigh = transportLow;
      transportStatus = 'Verified';
      transportNote = `ราคาเสนอจริงจากผู้ขนส่ง (${trips} เที่ยว)`;
    } else if (distanceKm <= 160) {
      transportLow = round2(trips * rates.transport.coldTruckEastToBkkMid);
      transportHigh = round2(trips * rates.transport.coldTruckEastToBkkMid);
      transportStatus = 'Estimated';
      transportNote = `รถห้องเย็นราคากลาง ${rates.transport.coldTruckEastToBkkMid.toLocaleString()} บ./เที่ยว × ${trips} เที่ยว (${originProv.nameTh}→${destProv.nameTh})`;
    } else {
      transportLow = round2(trips * rates.transport.coldTruckEastToBkkLow * distanceMultiplier);
      transportHigh = round2(trips * rates.transport.coldTruckEastToBkkHigh * distanceMultiplier);
      transportStatus = 'Estimated';
      transportNote = `รถห้องเย็นเหมาเที่ยวตามระยะทาง ${distanceKm} กม. × ${trips} เที่ยว`;
    }
  }

  // 6. Other Costs
  const otherCost = Math.max(0, Number(input.otherCost || 0));
  const otherStatus = otherCost > 0 ? 'User Input' : 'Verified';

  // 7. Transport Loss (Drip loss 2.0–2.5% + Quality loss 0–2.0% = 2.0–4.5%)
  const lossLowPct = round2(rates.loss.dripLossLowPct + rates.loss.qualityLossLowPct);
  const lossHighPct = round2(rates.loss.dripLossHighPct + rates.loss.qualityLossHighPct);
  const deliveredWeightHigh = round2(weightKg * (1 - lossLowPct / 100)); // Best case (2% loss -> 980 kg)
  const deliveredWeightLow = round2(weightKg * (1 - lossHighPct / 100)); // High loss case (4.5% loss -> 955 kg)

  const totalCostLow = round2(shrimpTotal + catchingLow + sortingLow + packingLow + iceLow + packagingLow + transportLow + otherCost);
  const totalCostHigh = round2(shrimpTotal + catchingHigh + sortingHigh + packingHigh + iceHigh + packagingHigh + transportHigh + otherCost);

  const landedCostLow = round2(totalCostLow / deliveredWeightHigh);
  const landedCostHigh = round2(totalCostHigh / deliveredWeightLow);

  const breakdown = [
    { key: 'shrimp', label: `ราคากุ้งหน้าฟาร์ม (${weightKg.toLocaleString()} กก. × ${farmPricePerKg} บ.)`, low: shrimpTotal, high: shrimpTotal, status: input.priceStatus || 'User Input', note: 'ราคาหน้าฟาร์ม' },
    { key: 'catching', label: 'ค่าจับกุ้ง', low: catchingLow, high: catchingHigh, status: catchingStatus, note: catchingNote },
    { key: 'sorting', label: `ค่าคัดไซซ์ (${sorters} คน)`, low: sortingLow, high: sortingHigh, status: sortingStatus, note: hasOwnWorkers ? 'ฟาร์มมีคนงานเอง (0 บ.)' : `${rates.sorting.dailyPerPersonLow}–${rates.sorting.dailyPerPersonHigh} บ./คน/วัน` },
    { key: 'packing', label: `ค่าแพ็ก (${packers} คน)`, low: packingLow, high: packingHigh, status: packingStatus, note: hasOwnWorkers ? 'ฟาร์มมีคนงานเอง (0 บ.)' : `${rates.packing.dailyPerPersonLow}–${rates.packing.dailyPerPersonHigh} บ./คน/วัน` },
    { key: 'ice', label: 'ค่าน้ำแข็ง', low: iceLow, high: iceHigh, status: iceStatus, note: iceNote },
    { key: 'packaging', label: 'ค่าบรรจุภัณฑ์ (กล่องโฟม/ลัง)', low: packagingLow, high: packagingHigh, status: packagingStatus, note: packagingNote },
    { key: 'transport', label: 'ค่าขนส่ง', low: transportLow, high: transportHigh, status: transportStatus, note: transportNote },
    { key: 'other', label: 'ค่าใช้จ่ายอื่น', low: otherCost, high: otherCost, status: otherStatus, note: otherCost > 0 ? 'ผู้ใช้งานกรอกเพิ่ม' : 'ไม่มีค่าใช้จ่ายเพิ่มเติม' },
  ];

  const hasEstimatedOrMissing = breakdown.some((b) => b.status === 'Estimated' || b.status === 'Missing') || lossLowPct !== lossHighPct;
  const freshness = evaluateFreshness({ transitHours, tempC: input.tempC, settings });

  return {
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
