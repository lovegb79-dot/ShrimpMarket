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

export const STORAGE_KEY = 'shrimpmarket_brd_v5';

const memoryStore = new Map();

// ข้อมูลบัญชีเริ่มต้นสำหรับทดสอบระบบ (แยกฝั่งผู้ใช้ทั่วไป vs ฝั่ง Admin/Super Admin)
const SEED_CREDENTIALS = {
  u_farmer_01: { username: 'farmer01', email: 'farmer01@shrimpmarket.th', pwd: 'Farm.2026' },
  u_farmer_02: { username: 'farmer02', email: 'farmer02@shrimpmarket.th', pwd: 'Pond.2026' },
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
    version: 5,
    payments: [],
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
    if (!parsed || parsed.version !== 5 || !Array.isArray(parsed.users)) {
      const initial = createInitialState();
      saveState(initial);
      return clone(initial);
    }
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
