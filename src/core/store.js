/**
 * ShrimpMarket — Persistent State Store (localStorage + in-memory fallback)
 * Adds Demo Account Credentials (hashed via auth.js) + Security Logs + Strict Role Isolation.
 * Strictly NO online payment and NO shopping cart.
 */

import {
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_PROVINCES,
  INITIAL_COST_RATES,
  INITIAL_REFERENCE_PRICES,
  INITIAL_USERS,
  INITIAL_LOTS,
  INITIAL_BUYER_DEMANDS,
  INITIAL_CREWS,
  INITIAL_CREW_BOOKINGS,
  INITIAL_TRANSPORTERS,
  INITIAL_DEALS,
  INITIAL_REVIEWS,
  INITIAL_ADMIN_LOGS,
} from '../data/seed.js';
import { hashPassword } from './auth.js';
import { getOrderedProvinces } from '../data/thailandProvinces.js';

export const STORAGE_KEY = 'shrimpmarket_brd_v5';

const memoryStore = new Map();

// ข้อมูลบัญชีเริ่มต้นสำหรับทดสอบระบบ (แยกฝั่งผู้ใช้ทั่วไป vs ฝั่ง Admin/Super Admin)
const SEED_CREDENTIALS = {
  u_farmer_01: { username: 'farmer01', email: 'farmer01@shrimpmarket.th', pwd: 'Farm.2026' },
  u_farmer_02: { username: 'farmer02', email: 'farmer02@shrimpmarket.th', pwd: 'Pond.2026' },
  u_farmer_03: { username: 'farmer03', email: 'farmer03@shrimpmarket.th', pwd: 'Rayong.2026' },
  u_buyer_free: { username: 'buyerfree', email: 'buyerfree@shrimpmarket.th', pwd: 'Free.2026' },
  u_buyer_pro: { username: 'buyerpro', email: 'buyerpro@shrimpmarket.th', pwd: 'Pro.2026' },
  u_crew_01: { username: 'crew01', email: 'crew01@shrimpmarket.th', pwd: 'Crew.2026' },
  u_transport_01: { username: 'trans01', email: 'trans01@shrimpmarket.th', pwd: 'Cold.2026' },
  u_admin_01: { username: 'admin', email: 'admin@shrimpmarket.th', pwd: 'Admin@2026' },
  u_super_admin: { username: 'superadmin', email: 'super@shrimpmarket.th', pwd: 'Super.2026' },
};

function hasLocalStorage() {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return false;
    const probe = '__sm_brd_v3_probe__';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// สร้างรายการผู้ใช้เริ่มต้นพร้อมแฮชรหัสผ่านและอีเมล
function buildUsersWithAuth() {
  return clone(INITIAL_USERS).map((u) => {
    const cred = SEED_CREDENTIALS[u.id] || { username: u.id, email: `${u.id}@shrimpmarket.th`, pwd: 'Demo.2026' };
    return {
      ...u,
      username: cred.username,
      email: cred.email,
      passwordHash: hashPassword(cred.pwd, `seed_${u.id}`),
      failedAttempts: 0,
      lockedUntil: null,
    };
  });
}

// สร้างสถานะเริ่มต้นทั้งหมดของระบบ ShrimpMarket
export function createInitialState() {
  return {
    version: 7,
    payments: [],
    lineAlertLogs: [],
    systemSettings: clone(INITIAL_SYSTEM_SETTINGS),
    provinces: clone(INITIAL_PROVINCES),
    costRates: clone(INITIAL_COST_RATES),
    referencePrices: clone(INITIAL_REFERENCE_PRICES),
    users: buildUsersWithAuth(),
    lots: clone(INITIAL_LOTS),
    buyerDemands: clone(INITIAL_BUYER_DEMANDS),
    crews: clone(INITIAL_CREWS),
    crewBookings: clone(INITIAL_CREW_BOOKINGS),
    transporters: clone(INITIAL_TRANSPORTERS),
    deals: clone(INITIAL_DEALS),
    reviews: clone(INITIAL_REVIEWS),
    adminLogs: clone(INITIAL_ADMIN_LOGS),
    securityLogs: [
      {
        id: 'sec_001',
        event: 'SYSTEM_INIT',
        actor: 'System',
        detail: 'เปิดใช้งานนโยบายรหัสผ่าน 8–10 ตัวอักษร และระบบล็อกบัญชีอัตโนมัติเมื่อกรอกผิด 3 ครั้ง',
        at: '2026-12-07T08:00:00Z',
      },
    ],
    notifications: [
      {
        id: 'noti_001',
        role: 'crew_leader',
        message: 'ฟาร์มบางปะกง อควาคัลเจอร์ จองทีมจับกุ้งวันที่ 19 ธ.ค. 2569 (3,000 กก.) — กรุณาตอบรับภายใน 24 ชม.',
        at: '2026-12-07T08:05:00Z',
        is_sample: true,
      },
    ],
  };
}

function hydrateLegacyState(parsed) {
  const seedUsersById = new Map(INITIAL_USERS.map((u) => [u.id, u]));
  const seedLotsById = new Map(INITIAL_LOTS.map((l) => [l.id, l]));
  const seedCrewsById = new Map(INITIAL_CREWS.map((c) => [c.id, c]));
  const provNameById = new Map((parsed.provinces || INITIAL_PROVINCES).map((p) => [p.id, p.nameTh]));

  parsed.users = parsed.users.map((u) => {
    const seed = seedUsersById.get(u.id);
    if (u.role !== 'farmer') return u;
    return {
      ...u,
      district: u.district || seed?.district || 'เมือง',
      province: u.province || seed?.province || provNameById.get(u.provinceId) || 'ฉะเชิงเทรา',
      monthlyCapacityKg: Number.isFinite(Number(u.monthlyCapacityKg))
        ? Number(u.monthlyCapacityKg)
        : (seed?.monthlyCapacityKg ?? 5000),
      completedDealsCount: Number.isFinite(Number(u.completedDealsCount))
        ? Number(u.completedDealsCount)
        : (seed?.completedDealsCount ?? 0),
      coldChainType: u.coldChainType === 'frozen' ? 'frozen' : (seed?.coldChainType || 'chilled'),
    };
  });

  if (Array.isArray(parsed.lots)) {
    parsed.lots = parsed.lots.map((l) => {
      const seed = seedLotsById.get(l.id);
      const owner = parsed.users.find((u) => u.id === l.farmerId);
      return {
        ...l,
        district: l.district || seed?.district || owner?.district || 'เมือง',
        province: l.province || seed?.province || owner?.province || provNameById.get(l.provinceId) || 'ฉะเชิงเทรา',
        monthlyCapacityKg: Number.isFinite(Number(l.monthlyCapacityKg))
          ? Number(l.monthlyCapacityKg)
          : (seed?.monthlyCapacityKg ?? owner?.monthlyCapacityKg ?? 5000),
        completedDealsCount: Number.isFinite(Number(l.completedDealsCount))
          ? Number(l.completedDealsCount)
          : (seed?.completedDealsCount ?? owner?.completedDealsCount ?? 0),
        ratingAvg: Number.isFinite(Number(l.ratingAvg))
          ? Number(l.ratingAvg)
          : (seed?.ratingAvg ?? owner?.ratingAvg ?? 4.7),
        coldChainType: l.coldChainType === 'frozen' ? 'frozen' : (seed?.coldChainType || 'chilled'),
      };
    });
  }

  if (Array.isArray(parsed.crews)) {
    parsed.crews = parsed.crews.map((c) => {
      const seed = seedCrewsById.get(c.id);
      return {
        ...c,
        district: c.district || seed?.district || (Array.isArray(c.districts) && c.districts[0]) || '',
        province: c.province || seed?.province || provNameById.get(c.provinceId) || '',
        taskCodes: Array.isArray(c.taskCodes) ? c.taskCodes : (seed?.taskCodes || ['harvest', 'sorting', 'packing']),
      };
    });
  }

  if (Array.isArray(parsed.deals)) {
    parsed.deals = parsed.deals.map((d) => ({
      ...d,
      coldChainType: d.coldChainType === 'frozen' ? 'frozen' : 'chilled',
      province: d.province || provNameById.get(d.originProvinceId) || 'ฉะเชิงเทรา',
      district: d.district || 'บางปะกง',
    }));
  }

  parsed.version = 6;
  return parsed;
}

export function getState() {
  const raw = hasLocalStorage()
    ? globalThis.localStorage.getItem(STORAGE_KEY)
    : memoryStore.get(STORAGE_KEY);

  if (!raw) {
    const initial = createInitialState();
    saveState(initial);
    return clone(initial);
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.users) || ![5, 6, 7].includes(parsed.version)) {
      const initial = createInitialState();
      saveState(initial);
      return clone(initial);
    }
    if (parsed.version < 7) {
      const hydrated = hydrateLegacyState(parsed);
      hydrated.provinces = getOrderedProvinces(hydrated.provinces);
      // อัปเกรดล็อตตัวอย่างให้เป็น 3 ฟาร์มนำร่อง (ฉะเชิงเทรา, ชลบุรี, ระยอง) ครบ 5 ไซซ์ 40–80 ตัว/กก.
      const realUserLots = (hydrated.lots || []).filter((l) => !l.is_sample);
      hydrated.lots = [...realUserLots, ...clone(INITIAL_LOTS)];
      const existingIds = new Set(hydrated.users.map((u) => u.id));
      for (const su of buildUsersWithAuth()) {
        if (!existingIds.has(su.id)) hydrated.users.push(su);
      }
      if (!Array.isArray(hydrated.lineAlertLogs)) hydrated.lineAlertLogs = [];
      hydrated.version = 7;
      saveState(hydrated);
      return clone(hydrated);
    }
    const hasLiveSupabaseProvinces =
      Array.isArray(parsed.provinces) && parsed.provinces.some((p) => p && p.fromSupabase);
    if (
      !hasLiveSupabaseProvinces &&
      (!Array.isArray(parsed.provinces) || parsed.provinces.length < 77 || parsed.provinces[2]?.id !== 'rayong')
    ) {
      parsed.provinces = getOrderedProvinces(parsed.provinces);
      saveState(parsed);
    }
    if (!Array.isArray(parsed.lineAlertLogs)) parsed.lineAlertLogs = [];
    return clone(parsed);
  } catch {
    const initial = createInitialState();
    saveState(initial);
    return clone(initial);
  }
}

export function saveState(state) {
  const serialized = JSON.stringify(state);
  if (hasLocalStorage()) {
    globalThis.localStorage.setItem(STORAGE_KEY, serialized);
  } else {
    memoryStore.set(STORAGE_KEY, serialized);
  }
  return clone(state);
}

export function resetState() {
  if (hasLocalStorage()) {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } else {
    memoryStore.delete(STORAGE_KEY);
  }
  const initial = createInitialState();
  saveState(initial);
  return clone(initial);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function buildCsv(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}
