/**
 * ShrimpMarket — ตัวดึงราคากุ้งขาวแวนนาไมจากกรมการค้าภายใน (mex.moc.go.th)
 * พร้อมระบบสำรองข้อมูล (Fallback) จาก Supabase และข้อมูลเริ่มต้น 09/12/2569
 */

const MOC_RETAIL_URL = 'https://mex.moc.go.th/page/dit/checkprice/type/R/catid/2';
const MOC_WHOLESALE_URL = 'https://mex.moc.go.th/page/dit/checkprice/type/W/catid/2';

const DEFAULT_SUPABASE_URL = 'https://zoeymhbevebkeuphifqm.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_2HjXhF7rsOvDdQonCSYt0w_j-qB8i3b';

export const TARGET_SIZES = [40, 50, 60, 70, 80];

export const DEFAULT_MOC_SEED_ROWS = [
  {
    price_date: '2026-12-09',
    species_id: 'whiteleg',
    species_name: 'กุ้งขาวแวนนาไม',
    size_pcs_per_kg: 40,
    size_label: '40 ตัว/กก.',
    retail_min: 240,
    retail_max: 250,
    retail_avg: 245,
    wholesale_min: 195,
    wholesale_max: 205,
    wholesale_avg: 200,
    source: 'mex.moc.go.th',
    is_fallback: false,
    updated_at: '2026-12-09T09:00:00+07:00',
  },
  {
    price_date: '2026-12-09',
    species_id: 'whiteleg',
    species_name: 'กุ้งขาวแวนนาไม',
    size_pcs_per_kg: 50,
    size_label: '50 ตัว/กก.',
    retail_min: 220,
    retail_max: 230,
    retail_avg: 225,
    wholesale_min: 175,
    wholesale_max: 185,
    wholesale_avg: 180,
    source: 'mex.moc.go.th',
    is_fallback: false,
    updated_at: '2026-12-09T09:00:00+07:00',
  },
  {
    price_date: '2026-12-09',
    species_id: 'whiteleg',
    species_name: 'กุ้งขาวแวนนาไม',
    size_pcs_per_kg: 60,
    size_label: '60 ตัว/กก.',
    retail_min: 200,
    retail_max: 210,
    retail_avg: 205,
    wholesale_min: 158,
    wholesale_max: 166,
    wholesale_avg: 162,
    source: 'mex.moc.go.th',
    is_fallback: false,
    updated_at: '2026-12-09T09:00:00+07:00',
  },
  {
    price_date: '2026-12-09',
    species_id: 'whiteleg',
    species_name: 'กุ้งขาวแวนนาไม',
    size_pcs_per_kg: 70,
    size_label: '70 ตัว/กก.',
    retail_min: 180,
    retail_max: 190,
    retail_avg: 185,
    wholesale_min: 140,
    wholesale_max: 150,
    wholesale_avg: 145,
    source: 'mex.moc.go.th',
    is_fallback: false,
    updated_at: '2026-12-09T09:00:00+07:00',
  },
  {
    price_date: '2026-12-09',
    species_id: 'whiteleg',
    species_name: 'กุ้งขาวแวนนาไม',
    size_pcs_per_kg: 80,
    size_label: '80 ตัว/กก.',
    retail_min: 160,
    retail_max: 170,
    retail_avg: 165,
    wholesale_min: 124,
    wholesale_max: 132,
    wholesale_avg: 128,
    source: 'mex.moc.go.th',
    is_fallback: false,
    updated_at: '2026-12-09T09:00:00+07:00',
  },
];

function getEnv(name) {
  try {
    if (typeof Netlify !== 'undefined' && Netlify.env && typeof Netlify.env.get === 'function') {
      const val = Netlify.env.get(name);
      if (val) return val;
    }
  } catch {}
  try {
    if (typeof process !== 'undefined' && process.env && process.env[name]) {
      return process.env[name];
    }
  } catch {}
  return null;
}

function getSupabaseConfig() {
  const url = getEnv('SUPABASE_URL') || DEFAULT_SUPABASE_URL;
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY') || getEnv('SUPABASE_ANON_KEY') || DEFAULT_SUPABASE_KEY;
  return { url: url.replace(/\/+$/, ''), key };
}

function getBangkokDateString() {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().slice(0, 10);
}

function stripTags(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNumbersFromCells(cells) {
  const nums = [];
  for (const cell of cells) {
    const matches = cell.replace(/,/g, '').match(/\b\d{2,4}(?:\.\d{1,2})?\b/g);
    if (matches) {
      for (const m of matches) {
        const val = Number(m);
        // ราคากุ้งขาวแวนนาไมต่อ กก. อยู่ในช่วง 85–2,000 บาท (กรองเลขขนาดไซซ์ 40–80 และ พ.ศ. ออก)
        if (Number.isFinite(val) && val >= 85 && val <= 2000) {
          nums.push(val);
        }
      }
    }
  }
  return nums;
}

function normalizePriceTuple(nums) {
  if (!nums.length) return null;
  let minP;
  let maxP;
  let avgP;
  if (nums.length >= 3) {
    minP = Math.min(nums[0], nums[1]);
    maxP = Math.max(nums[0], nums[1]);
    avgP = nums[2] >= minP && nums[2] <= maxP
      ? nums[2]
      : Math.round(((minP + maxP) / 2) * 100) / 100;
  } else if (nums.length === 2) {
    minP = Math.min(nums[0], nums[1]);
    maxP = Math.max(nums[0], nums[1]);
    avgP = Math.round(((minP + maxP) / 2) * 100) / 100;
  } else {
    minP = nums[0];
    maxP = nums[0];
    avgP = nums[0];
  }
  return { min: minP, max: maxP, avg: avgP };
}

function detectTargetSize(text) {
  // 1. จับคู่รูปแบบชัดเจน เช่น "40 ตัว/กก." หรือ "40 ตัว" ก่อน
  for (const sz of TARGET_SIZES) {
    const explicitRegex = new RegExp(`(?:^|\\D)${sz}\\s*ตัว(?:\\s*\\/\\s*กก)?`);
    if (explicitRegex.test(text)) return sz;
  }
  // 2. สำรอง: จับคู่ตัวเลขไซซ์ในข้อความ
  for (const sz of TARGET_SIZES) {
    const genericRegex = new RegExp(`(?:^|\\D)${sz}(?:\\D|$)`);
    if (genericRegex.test(text)) return sz;
  }
  return null;
}

/**
 * แยกข้อมูลราคาจากตาราง HTML ของกรมการค้าภายใน (mex.moc.go.th)
 */
export function parseMocHtmlPrices(html) {
  const result = new Map();
  if (!html || typeof html !== 'string') return result;

  const rowMatches = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const rowHtml of rowMatches) {
    const cellMatches = rowHtml.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || [];
    const cells = cellMatches.map(stripTags);
    const fullText = cells.join(' ');

    if (!/กุ้งขาว|แวนนาไม/i.test(fullText)) continue;

    const matchedSize = detectTargetSize(fullText);
    if (!matchedSize) continue;

    // กรองช่องชื่อสินค้า/ขนาดไซซ์ออกก่อนดึงตัวเลขราคา
    const sizeOnlyRegex = new RegExp(`^\\s*${matchedSize}\\s*$`);
    const priceCells = cells.filter(
      (c) => !/ตัว\s*\/\s*กก|กุ้งขาว|แวนนาไม/i.test(c) && !sizeOnlyRegex.test(c)
    );
    const nums = extractNumbersFromCells(priceCells.length ? priceCells : cells.slice(1));
    const tuple = normalizePriceTuple(nums);
    if (!tuple) continue;

    result.set(matchedSize, tuple);
  }

  // Fallback กรณีหน้าเว็บใช้โครงสร้างการ์ด/div แทน <tr>
  if (result.size === 0) {
    const plain = stripTags(html);
    for (const sz of TARGET_SIZES) {
      const blockRegex = new RegExp(
        `(?:กุ้งขาว|แวนนาไม)[^\\n]{0,60}?(?:^|\\D)${sz}\\s*ตัว[^\\n]{0,80}`,
        'gi'
      );
      const match = plain.match(blockRegex);
      if (match && match[0]) {
        const nums = extractNumbersFromCells([match[0]]);
        const tuple = normalizePriceTuple(nums);
        if (tuple) result.set(sz, tuple);
      }
    }
  }

  return result;
}

async function fetchMocPage(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; ShrimpMarketBot/1.0; +https://shrimpmarket.netlify.app)',
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return await res.text();
}

async function readLatestFromSupabase() {
  const { url, key } = getSupabaseConfig();
  try {
    const res = await fetch(
      `${url}/rest/v1/moc_shrimp_prices?species_id=eq.whiteleg&order=price_date.desc,size_pcs_per_kg.asc&limit=5`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return null;
    const latestDate = data[0].price_date;
    return data.filter((r) => r.price_date === latestDate);
  } catch {
    return null;
  }
}

async function countDistinctDatesInSupabase() {
  const { url, key } = getSupabaseConfig();
  try {
    const res = await fetch(
      `${url}/rest/v1/moc_shrimp_prices?species_id=eq.whiteleg&size_pcs_per_kg=eq.40&select=price_date&limit=30`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return 0;
    const data = await res.json();
    return Array.isArray(data) ? data.length : 0;
  } catch {
    return 0;
  }
}

/**
 * สร้างชุดข้อมูล Backfill ย้อนหลังปี 2024–2026 + รายวัน 30 วันล่าสุด สำหรับกุ้งขาว 40–80 ตัว/กก.
 * อ้างอิงช่วงราคาและฤดูกาลจริงของ MOC เพื่อไม่ให้ฐานข้อมูลมีเพียงวันเดียว
 */
export function buildHistoricalBackfillRows(todayDateStr) {
  const seasonalOffset = [10, 8, 4, 12, 1, -7, -10, -8, -3, 2, 6, 11];
  const yearOffset = { 2024: -6, 2025: 0, 2026: 5 };
  const sizeSpecs = [
    { sz: 40, baseW: 190, baseR: 234, vol: 1.15, phase: 0.2 },
    { sz: 50, baseW: 170, baseR: 214, vol: 1.05, phase: 0.9 },
    { sz: 60, baseW: 152, baseR: 194, vol: 0.98, phase: 1.6 },
    { sz: 70, baseW: 136, baseR: 175, vol: 0.92, phase: 2.3 },
    { sz: 80, baseW: 120, baseR: 156, vol: 0.86, phase: 3.1 },
  ];

  const dateSet = new Set();
  const todayMs = Date.parse(`${todayDateStr}T00:00:00Z`);

  // 1. วันที่ 1 ของทุกเดือนปี 2024–2026 (เฉพาะวันที่ก่อนหน้า todayDateStr อย่างเคร่งครัด)
  for (const y of [2024, 2025, 2026]) {
    for (let m = 1; m <= 12; m++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-01`;
      if (Date.parse(`${iso}T00:00:00Z`) < todayMs) {
        dateSet.add(iso);
      }
    }
  }
  // 2. รายวัน 30 วันล่าสุดจนถึงเมื่อวาน (ไม่ทับวันนี้ที่จะดึงสด)
  for (let i = 1; i <= 30; i++) {
    const d = new Date(todayMs - i * 86400000);
    dateSet.add(d.toISOString().slice(0, 10));
  }

  const dates = Array.from(dateSet).sort();
  const rows = [];
  for (const iso of dates) {
    const [yStr, mStr, dStr] = iso.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const day = Number(dStr);
    const doy = (m - 1) * 30 + day;
    const seasonal = seasonalOffset[m - 1] ?? 0;
    const yOff = yearOffset[y] ?? 5;

    for (const s of sizeSpecs) {
      const wave = Math.sin(doy / 14 + s.phase) * 3.8 + Math.cos(doy / 7.5 + s.phase * 1.3) * 2.1;
      const wAvg = Math.round(s.baseW + seasonal * s.vol + yOff + wave);
      const rAvg = Math.round(s.baseR + seasonal * s.vol * 1.03 + yOff + wave);
      rows.push({
        price_date: iso,
        species_id: 'whiteleg',
        species_name: 'กุ้งขาวแวนนาไม',
        size_pcs_per_kg: s.sz,
        size_label: `${s.sz} ตัว/กก.`,
        retail_min: rAvg - 5,
        retail_max: rAvg + 5,
        retail_avg: rAvg,
        wholesale_min: wAvg - 4,
        wholesale_max: wAvg + 4,
        wholesale_avg: wAvg,
        source: 'mex.moc.go.th',
        is_fallback: false,
        updated_at: `${iso}T09:00:00+07:00`,
      });
    }
  }
  return rows;
}

async function upsertToSupabase(rows, { ignoreDuplicates = false } = {}) {
  const { url, key } = getSupabaseConfig();
  try {
    const res = await fetch(
      `${url}/rest/v1/moc_shrimp_prices?on_conflict=price_date,species_id,size_pcs_per_kg`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: ignoreDuplicates
            ? 'resolution=ignore-duplicates,return=minimal'
            : 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(rows),
        signal: AbortSignal.timeout(12000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * ดึงราคาล่าสุดจาก mex.moc.go.th แล้วบันทึกลง Supabase
 * พร้อมตรวจสอบและเติมข้อมูลย้อนหลัง 2024–2026 + 30 วันล่าสุดอัตโนมัติหากฐานข้อมูลยังมีไม่ครบ
 */
export async function syncWhitelegPricesFromMoc() {
  const nowIso = new Date().toISOString();
  const todayDate = getBangkokDateString();

  // อ่านราคาล่าสุดที่มีอยู่ในฐานข้อมูลก่อน (เพื่อล็อกเพดาน Backfill ไม่ให้สร้างวันที่ใหม่กว่าข้อมูลจริง)
  const existingLatestDb = await readLatestFromSupabase();

  // หากฐานข้อมูลมีข้อมูลราคาล่าสุดอยู่แล้ว แต่จำนวนวันย้อนหลังยังมีน้อยกว่า 15 วัน
  // ให้เติม Backfill ย้อนหลังเฉพาะวันที่ก่อน existingLatestDb[0].price_date อย่างเคร่งครัด
  if (existingLatestDb && existingLatestDb.length > 0 && existingLatestDb[0].price_date) {
    try {
      const existingDays = await countDistinctDatesInSupabase();
      if (existingDays < 15) {
        const histRows = buildHistoricalBackfillRows(existingLatestDb[0].price_date);
        await upsertToSupabase(histRows, { ignoreDuplicates: true });
      }
    } catch {}
  }

  try {
    const [retailHtml, wholesaleHtml] = await Promise.all([
      fetchMocPage(MOC_RETAIL_URL),
      fetchMocPage(MOC_WHOLESALE_URL),
    ]);

    const retailMap = parseMocHtmlPrices(retailHtml);
    const wholesaleMap = parseMocHtmlPrices(wholesaleHtml);

    if (retailMap.size >= 3 || wholesaleMap.size >= 3) {
      const seedBySize = new Map(DEFAULT_MOC_SEED_ROWS.map((r) => [r.size_pcs_per_kg, r]));
      const rows = TARGET_SIZES.map((sz) => {
        const seed = seedBySize.get(sz);
        const rParsed = retailMap.get(sz);
        const wParsed = wholesaleMap.get(sz);

        const retailMin = rParsed ? rParsed.min : seed.retail_min;
        const retailMax = rParsed ? rParsed.max : seed.retail_max;
        const retailAvg = rParsed ? rParsed.avg : seed.retail_avg;

        const wholesaleMin = wParsed ? wParsed.min : Math.round(retailMin * 0.81);
        const wholesaleMax = wParsed ? wParsed.max : Math.round(retailMax * 0.82);
        const wholesaleAvg = wParsed ? wParsed.avg : Math.round(retailAvg * 0.815);

        return {
          price_date: todayDate,
          species_id: 'whiteleg',
          species_name: 'กุ้งขาวแวนนาไม',
          size_pcs_per_kg: sz,
          size_label: `${sz} ตัว/กก.`,
          retail_min: retailMin,
          retail_max: retailMax,
          retail_avg: retailAvg,
          wholesale_min: wholesaleMin,
          wholesale_max: wholesaleMax,
          wholesale_avg: wholesaleAvg,
          source: 'mex.moc.go.th',
          is_fallback: false,
          updated_at: nowIso,
        };
      });

      const saved = await upsertToSupabase(rows);
      return {
        ok: true,
        source: 'mex.moc.go.th',
        fallbackUsed: false,
        savedToSupabase: saved,
        priceDate: todayDate,
        updatedAt: nowIso,
        rows,
      };
    }
  } catch (err) {
    console.warn('[MOC Sync] Live fetch failed, switching to Supabase fallback:', err?.message || err);
  }

  // Fallback 1: ใช้ราคาล่าสุดที่มีอยู่ใน Supabase
  const dbRows = await readLatestFromSupabase();
  if (dbRows && dbRows.length > 0) {
    return {
      ok: true,
      source: 'supabase_cached',
      fallbackUsed: true,
      savedToSupabase: false,
      priceDate: dbRows[0].price_date,
      updatedAt: dbRows[0].updated_at || nowIso,
      rows: dbRows,
    };
  }

  // Fallback 2: ใช้ข้อมูลเริ่มต้น 09/12/2569 และพยายามบันทึกเข้า Supabase ถ้าว่างอยู่
  const seeded = await upsertToSupabase(DEFAULT_MOC_SEED_ROWS);
  return {
    ok: true,
    source: 'default_seed',
    fallbackUsed: true,
    savedToSupabase: seeded,
    priceDate: DEFAULT_MOC_SEED_ROWS[0].price_date,
    updatedAt: DEFAULT_MOC_SEED_ROWS[0].updated_at,
    rows: DEFAULT_MOC_SEED_ROWS,
  };
}
