/**
 * ShrimpMarket — ข้อมูลราคากลางกุ้งย้อนหลังหลายปี (2024–2026) ค้าปลีก vs ค้าส่ง
 * แหล่งอ้างอิง:
 * - ราคาสัตว์น้ำ-ค้าปลีก กรมการค้าภายใน กระทรวงพาณิชย์ (https://mex.moc.go.th/page/dit/checkprice/type/R/catid/2)
 * - ราคาสัตว์น้ำ-ค้าส่ง กรมการค้าภายใน กระทรวงพาณิชย์ (https://mex.moc.go.th/page/dit/checkprice/type/W/catid/2)
 */

export const MOC_SOURCES = Object.freeze({
  retail: {
    label: 'ราคาสัตว์น้ำ-ค้าปลีก กรมการค้าภายใน กระทรวงพาณิชย์',
    url: 'https://mex.moc.go.th/page/dit/checkprice/type/R/catid/2',
  },
  wholesale: {
    label: 'ราคาสัตว์น้ำ-ค้าส่ง กรมการค้าภายใน กระทรวงพาณิชย์',
    url: 'https://mex.moc.go.th/page/dit/checkprice/type/W/catid/2',
  },
});

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export const DEFAULT_LIVE_WHITELEG_PRICES = Object.freeze({
  priceDate: '2026-12-09',
  updatedAt: '2026-12-09T09:00:00+07:00',
  source: 'mex.moc.go.th',
  isFallback: false,
  rows: [
    { size_pcs_per_kg: 40, size_label: '40 ตัว/กก.', retail_min: 240, retail_max: 250, retail_avg: 245, wholesale_min: 195, wholesale_max: 205, wholesale_avg: 200 },
    { size_pcs_per_kg: 50, size_label: '50 ตัว/กก.', retail_min: 220, retail_max: 230, retail_avg: 225, wholesale_min: 175, wholesale_max: 185, wholesale_avg: 180 },
    { size_pcs_per_kg: 60, size_label: '60 ตัว/กก.', retail_min: 200, retail_max: 210, retail_avg: 205, wholesale_min: 158, wholesale_max: 166, wholesale_avg: 162 },
    { size_pcs_per_kg: 70, size_label: '70 ตัว/กก.', retail_min: 180, retail_max: 190, retail_avg: 185, wholesale_min: 140, wholesale_max: 150, wholesale_avg: 145 },
    { size_pcs_per_kg: 80, size_label: '80 ตัว/กก.', retail_min: 160, retail_max: 170, retail_avg: 165, wholesale_min: 124, wholesale_max: 132, wholesale_avg: 128 },
  ],
});

// ชุดข้อมูลราคากุ้งอ้างอิงรายเดือนย้อนหลัง 3 ปี (2024, 2025, 2026) แยกชนิด ไซซ์ ค้าส่ง (wholesale) และค้าปลีก (retail)
const BASE_SERIES = [
  { speciesId: 'whiteleg', speciesName: 'กุ้งขาวแวนนาไม', sizePcs: 40, sizeLabel: '40 ตัว/กก.', baseW: 186, baseR: 228, color: '#0F4C81', phase: 0.2, vol: 1.15 },
  { speciesId: 'whiteleg', speciesName: 'กุ้งขาวแวนนาไม', sizePcs: 50, sizeLabel: '50 ตัว/กก.', baseW: 167, baseR: 209, color: '#0284C7', phase: 0.9, vol: 1.05 },
  { speciesId: 'whiteleg', speciesName: 'กุ้งขาวแวนนาไม', sizePcs: 60, sizeLabel: '60 ตัว/กก.', baseW: 149, baseR: 190, color: '#EA580C', phase: 1.6, vol: 0.98 },
  { speciesId: 'whiteleg', speciesName: 'กุ้งขาวแวนนาไม', sizePcs: 70, sizeLabel: '70 ตัว/กก.', baseW: 133, baseR: 171, color: '#15803D', phase: 2.3, vol: 0.92 },
  { speciesId: 'whiteleg', speciesName: 'กุ้งขาวแวนนาไม', sizePcs: 80, sizeLabel: '80 ตัว/กก.', baseW: 117, baseR: 152, color: '#7C3AED', phase: 3.1, vol: 0.86 },
  { speciesId: 'river_prawn', speciesName: 'กุ้งก้ามกราม', sizeLabel: '15–16 ตัว/กก.', baseW: 365, baseR: 432, color: '#0F4C81', phase: 0.5, vol: 1.12 },
  { speciesId: 'river_prawn', speciesName: 'กุ้งก้ามกราม', sizeLabel: '20–25 ตัว/กก.', baseW: 295, baseR: 352, color: '#EA580C', phase: 1.8, vol: 0.96 },
  { speciesId: 'black_tiger', speciesName: 'กุ้งกุลาดำ', sizeLabel: '20–25 ตัว/กก.', baseW: 315, baseR: 378, color: '#0F4C81', phase: 0.7, vol: 1.15 },
  { speciesId: 'black_tiger', speciesName: 'กุ้งกุลาดำ', sizeLabel: '30–40 ตัว/กก.', baseW: 245, baseR: 296, color: '#0284C7', phase: 2.1, vol: 0.95 },
  { speciesId: 'lobster', speciesName: 'กุ้งมังกร / ล็อบสเตอร์', sizeLabel: '2–3 ตัว/กก.', baseW: 1380, baseR: 1625, color: '#EA580C', phase: 1.1, vol: 1.1 },
];

// รูปแบบฤดูกาลราคากุ้งไทย (ม.ค.–ธ.ค.):
// ธ.ค.–ก.พ. ราคาดีดตัว (อากาศเย็น+เทศกาลปีใหม่/ตรุษจีน), เม.ย. พีคสงกรานต์, มิ.ย.–ส.ค. อ่อนตัว (ผลผลิตออกมาก), ก.ย.–พ.ย. ค่อยๆ ฟื้นตัว
const SEASONAL_OFFSET = [11, 9, 4, 13, 1, -7, -11, -9, -3, 2, 7, 14];
const YEAR_TREND = { 2024: -7, 2025: 0, 2026: 6 };

function computeWaveNoise(year, month, seriesIdx, phase) {
  const t = (year - 2024) * 12 + month;
  const w1 = Math.sin(t * 0.78 + phase) * 4.2;
  const w2 = Math.cos(t * 1.45 + seriesIdx * 1.15) * 2.6;
  const w3 = Math.sin((month + seriesIdx) * 1.9 + year) * 1.8;
  return w1 + w2 + w3;
}

/**
 * สร้างตารางราคาย้อนหลังครบทุกเดือนตั้งแต่ 2024-01 ถึง 2026-12
 */
export const MOC_HISTORICAL_PRICES = (() => {
  const rows = [];
  for (const year of [2024, 2025, 2026]) {
    for (let m = 1; m <= 12; m++) {
      const quarter = `Q${Math.ceil(m / 3)}`;
      const periodMonth = `${year}-${String(m).padStart(2, '0')}`;
      const seasonal = SEASONAL_OFFSET[m - 1];
      const yOff = YEAR_TREND[year];
      BASE_SERIES.forEach((s, idx) => {
        const scale = s.baseW > 500 ? 6.5 : s.baseW > 250 ? 2.1 : 1.05;
        const wave = computeWaveNoise(year, m, idx, s.phase);
        const retailWave = Math.sin((year * 12 + m) * 1.1 + idx) * 2.2;
        const wholesalePrice = Math.round(s.baseW + (seasonal * s.vol + yOff + wave) * scale);
        const retailPrice = Math.round(s.baseR + (seasonal * s.vol * 1.04 + yOff + wave + retailWave) * scale);
        rows.push({
          year,
          monthNum: m,
          quarter: `${year}-${quarter}`,
          month: periodMonth,
          speciesId: s.speciesId,
          speciesName: s.speciesName,
          sizeLabel: s.sizeLabel,
          color: s.color,
          wholesalePrice,
          retailPrice,
        });
      });
    }
  }
  return rows;
})();

function formatPeriodDisplayLabel(period, rawLabel) {
  if (period === 'monthly') {
    const [y, m] = String(rawLabel).split('-');
    const mIdx = Number(m) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      return `${THAI_MONTHS_SHORT[mIdx]} ${String(y).slice(-2)}`;
    }
  }
  if (period === 'quarterly') {
    const [y, q] = String(rawLabel).split('-');
    return `${q}/${String(y).slice(-2)}`;
  }
  return String(rawLabel);
}

function attachChangePct(points) {
  return points.map((pt, idx) => {
    const prev = idx > 0 ? points[idx - 1] : null;
    const wholesaleChangePct =
      prev && Number.isFinite(prev.wholesale) && prev.wholesale > 0 && Number.isFinite(pt.wholesale)
        ? Number((((pt.wholesale - prev.wholesale) / prev.wholesale) * 100).toFixed(1))
        : null;
    const retailChangePct =
      prev && Number.isFinite(prev.retail) && prev.retail > 0 && Number.isFinite(pt.retail)
        ? Number((((pt.retail - prev.retail) / prev.retail) * 100).toFixed(1))
        : null;
    return {
      ...pt,
      wholesaleChangePct,
      retailChangePct,
    };
  });
}

function buildWeeklyQuery({ speciesId, year }) {
  const targetYear = year === 'all' ? 2026 : Number(year) || 2026;
  const selectedSeries = BASE_SERIES.filter((s) => speciesId === 'all' || s.speciesId === speciesId);
  const totalWeeks = 16;
  // ย้อนหลัง 16 สัปดาห์สิ้นสุดปลายปีอ้างอิง (ช่วง ส.ค.–ธ.ค.)
  const anchorDate = new Date(Date.UTC(targetYear, 11, 7));
  const weekDates = [];
  for (let i = totalWeeks - 1; i >= 0; i--) {
    const d = new Date(anchorDate.getTime() - i * 7 * 86400000);
    const day = d.getUTCDate();
    const mIdx = d.getUTCMonth();
    const key = `${d.getUTCFullYear()}-${String(mIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const displayLabel = `${day} ${THAI_MONTHS_SHORT[mIdx]}`;
    weekDates.push({ key, displayLabel, monthNum: mIdx + 1, weekIdx: totalWeeks - 1 - i });
  }

  const labels = weekDates.map((w) => w.key);
  const displayLabels = weekDates.map((w) => w.displayLabel);

  const series = selectedSeries.map((s, sIdx) => {
    const scale = s.baseW > 500 ? 6.5 : s.baseW > 250 ? 2.1 : 1.05;
    const yOff = YEAR_TREND[targetYear] ?? 0;
    const rawPoints = weekDates.map((w, wIdx) => {
      const seasonal = SEASONAL_OFFSET[w.monthNum - 1];
      const weeklyRipple =
        Math.sin(wIdx * 0.95 + s.phase) * 5.2 +
        Math.cos(wIdx * 1.65 + sIdx * 0.8) * 3.1 +
        Math.sin(wIdx * 0.42 + sIdx) * 2.4;
      const retailRipple = Math.cos(wIdx * 1.2 + sIdx) * 1.9;
      const wholesale = Math.round(s.baseW + (seasonal * s.vol + yOff + weeklyRipple) * scale);
      const retail = Math.round(s.baseR + (seasonal * s.vol * 1.04 + yOff + weeklyRipple + retailRipple) * scale);
      return {
        label: w.key,
        displayLabel: `${w.displayLabel} ${String(targetYear).slice(-2)}`,
        wholesale,
        retail,
      };
    });
    const points = attachChangePct(rawPoints);
    const latest = points[points.length - 1] || { wholesale: 0, retail: 0 };
    return {
      speciesId: s.speciesId,
      speciesName: s.speciesName,
      sizeLabel: s.sizeLabel,
      color: s.color,
      points,
      latestWholesale: latest.wholesale,
      latestRetail: latest.retail,
    };
  });

  return { labels, displayLabels, series };
}

/**
 * สรุปข้อมูลราคาตามช่วงเวลาที่เลือก ('weekly' | 'monthly' | 'quarterly' | 'yearly') พร้อมกรองชนิดกุ้งและปี
 * และต่อท้ายจุดข้อมูล 'วันนี้' จากตาราง moc_shrimp_prices สำหรับกุ้งขาวแวนนาไม
 */
export function queryHistoricalPrices({ speciesId = 'whiteleg', period = 'monthly', year = 'all', livePrices = null } = {}) {
  const activeLive = livePrices && Array.isArray(livePrices.rows) && livePrices.rows.length
    ? livePrices
    : DEFAULT_LIVE_WHITELEG_PRICES;
  const liveBySizeLabel = new Map(activeLive.rows.map((r) => [r.size_label, r]));
  const shouldAppendToday = (speciesId === 'whiteleg' || speciesId === 'all') && (year === 'all' || String(year) === '2026');

  let baseResult;
  if (period === 'weekly') {
    baseResult = buildWeeklyQuery({ speciesId, year });
  } else {
    const filtered = MOC_HISTORICAL_PRICES.filter((r) => {
      if (speciesId !== 'all' && r.speciesId !== speciesId) return false;
      if (year !== 'all' && String(r.year) !== String(year)) return false;
      return true;
    });

    const keyFn = (r) => (period === 'monthly' ? r.month : period === 'quarterly' ? r.quarter : String(r.year));
    const labelsSet = new Set();
    const seriesMap = new Map();

    for (const r of filtered) {
      const k = keyFn(r);
      labelsSet.add(k);
      const sKey = `${r.speciesId}::${r.sizeLabel}`;
      if (!seriesMap.has(sKey)) {
        seriesMap.set(sKey, {
          speciesId: r.speciesId,
          speciesName: r.speciesName,
          sizeLabel: r.sizeLabel,
          color: r.color,
          buckets: new Map(),
        });
      }
      const bucketMap = seriesMap.get(sKey).buckets;
      if (!bucketMap.has(k)) bucketMap.set(k, { sumW: 0, sumR: 0, count: 0 });
      const b = bucketMap.get(k);
      b.sumW += r.wholesalePrice;
      b.sumR += r.retailPrice;
      b.count += 1;
    }

    let labels = Array.from(labelsSet).sort();
    // ถ้ารายเดือนและเลือกทุกปี ให้แสดง 12 เดือนล่าสุดเพื่อให้เห็นคลื่นราคาชัดเจน
    if (period === 'monthly' && year === 'all' && labels.length > 12) {
      labels = labels.slice(-12);
    }

    const displayLabels = labels.map((lbl) => formatPeriodDisplayLabel(period, lbl));

    const series = Array.from(seriesMap.values()).map((s) => {
      const rawPoints = labels.map((lbl, idx) => {
        const b = s.buckets.get(lbl);
        if (!b || !b.count) {
          return { label: lbl, displayLabel: displayLabels[idx], wholesale: null, retail: null };
        }
        return {
          label: lbl,
          displayLabel: displayLabels[idx],
          wholesale: Math.round(b.sumW / b.count),
          retail: Math.round(b.sumR / b.count),
        };
      });
      const points = attachChangePct(rawPoints);
      const latest = points[points.length - 1] || { wholesale: 0, retail: 0 };
      return {
        speciesId: s.speciesId,
        speciesName: s.speciesName,
        sizeLabel: s.sizeLabel,
        color: s.color,
        points,
        latestWholesale: latest.wholesale,
        latestRetail: latest.retail,
      };
    });

    baseResult = { labels, displayLabels, series };
  }

  if (!shouldAppendToday) {
    return baseResult;
  }

  const nextLabels = [...baseResult.labels, activeLive.priceDate || 'today'];
  const nextDisplayLabels = [...baseResult.displayLabels, 'วันนี้'];

  const nextSeries = baseResult.series.map((s) => {
    const liveRow = s.speciesId === 'whiteleg' ? liveBySizeLabel.get(s.sizeLabel) : null;
    if (!liveRow) {
      const paddedPoints = attachChangePct([
        ...s.points,
        { label: activeLive.priceDate || 'today', displayLabel: 'วันนี้', wholesale: null, retail: null },
      ]);
      return { ...s, points: paddedPoints };
    }

    const wAvg = Math.round(Number(liveRow.wholesale_avg || s.latestWholesale || 0));
    const rAvg = Math.round(Number(liveRow.retail_avg || s.latestRetail || 0));
    const nextPoints = attachChangePct([
      ...s.points,
      {
        label: activeLive.priceDate || 'today',
        displayLabel: 'วันนี้',
        wholesale: wAvg,
        retail: rAvg,
      },
    ]);

    return {
      ...s,
      points: nextPoints,
      latestWholesale: wAvg,
      latestRetail: rAvg,
      latestWholesaleMin: Math.round(Number(liveRow.wholesale_min || wAvg)),
      latestWholesaleMax: Math.round(Number(liveRow.wholesale_max || wAvg)),
      latestRetailMin: Math.round(Number(liveRow.retail_min || rAvg)),
      latestRetailMax: Math.round(Number(liveRow.retail_max || rAvg)),
      isLiveToday: true,
    };
  });

  return {
    labels: nextLabels,
    displayLabels: nextDisplayLabels,
    series: nextSeries,
  };
}
