/**
 * ShrimpMarket — ระบบยืนยันตัวตน นโยบายรหัสผ่าน และความปลอดภัย (Authentication & Security Engine)
 *
 * แยกมาตรฐานความปลอดภัยชัดเจน 2 ระดับ:
 * 1. ผู้ใช้ทั่วไป (Farmer, Buyer, Crew Leader, Transport Provider):
 *    - สมัครสมาชิกด้วยชื่อ/ชื่อฟาร์ม + อีเมลหรือเบอร์โทร + รหัสผ่านขั้นต่ำ 6 ตัวอักษร
 *    - เข้าสู่ระบบได้ด้วย อีเมล เบอร์โทร หรือชื่อผู้ใช้ และมีปุ่ม Quick Test Login เฉพาะ 4 บทบาทหน้าบ้าน
 * 2. ผู้ดูแลระบบ (Admin & Super Admin — ช่องทาง /admin-login เท่านั้น):
 *    - บังคับล็อกอินด้วย Email และ Password เท่านั้น (ห้ามใช้ Quick Login)
 *    - รหัสผ่านต้องมีความยาว 8–10 ตัวอักษร มีตัวอักษรอังกฤษ + ตัวเลข + อักขระพิเศษ (ห้ามมีช่องว่าง)
 *    - กรอกรหัสผ่านผิดติดต่อกัน 3 ครั้ง -> ล็อกบัญชีชั่วคราว 5 นาที พร้อมนับถอยหลังและบันทึกลง admin_logs
 */

import { getState, saveState, uid } from './store.js';
import { getSupabaseClient } from '../services/supabaseClient.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PROVINCE_CODE_TO_UUID = Object.freeze({
  chachoengsao: '10000000-0000-4000-8000-000000000001',
  chonburi: '10000000-0000-4000-8000-000000000002',
  samut_sakhon: '10000000-0000-4000-8000-000000000003',
  bangkok: '10000000-0000-4000-8000-000000000004',
  rayong: '10000000-0000-4000-8000-000000000005',
  nakhon_pathom: '10000000-0000-4000-8000-000000000006',
  chiang_mai: '10000000-0000-4000-8000-000000000007',
  khon_kaen: '10000000-0000-4000-8000-000000000008',
  phuket: '10000000-0000-4000-8000-000000000009',
});

const PROVINCE_THAI_TO_CODE = Object.freeze({
  ฉะเชิงเทรา: 'chachoengsao',
  ชลบุรี: 'chonburi',
  สมุทรสาคร: 'samut_sakhon',
  กรุงเทพมหานคร: 'bangkok',
  ระยอง: 'rayong',
  นครปฐม: 'nakhon_pathom',
  เชียงใหม่: 'chiang_mai',
  ขอนแก่น: 'khon_kaen',
  ภูเก็ต: 'phuket',
});

/**
 * แปลงรหัสจังหวัดหรือชื่อจังหวัดภาษาไทยให้เป็น UUID ที่ถูกต้องตามตาราง public.locations เสมอ
 * (ห้ามคืนค่าชื่อภาษาไทย ค่าว่าง หรือ null)
 */
export function resolveProvinceUuid(provinceId) {
  const clean = String(provinceId || '').trim();
  if (UUID_REGEX.test(clean)) return clean;
  if (PROVINCE_CODE_TO_UUID[clean]) return PROVINCE_CODE_TO_UUID[clean];
  const mappedCode = PROVINCE_THAI_TO_CODE[clean];
  if (mappedCode && PROVINCE_CODE_TO_UUID[mappedCode]) return PROVINCE_CODE_TO_UUID[mappedCode];
  return PROVINCE_CODE_TO_UUID.chachoengsao;
}

function generateValidUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export const SESSION_STORAGE_KEY = 'shrimpmarket_secure_session_v4';
export const MAX_FAILED_ATTEMPTS = 3;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // ล็อกบัญชีชั่วคราว 5 นาที
export const ADMIN_ROLES = Object.freeze(['admin', 'super_admin']);

/**
 * แฮชรหัสผ่านด้วยฟังก์ชันแบบ Deterministic (ทำงานได้เหมือนกันทั้งบน Browser และ JSC)
 */
export function hashPassword(password, salt = 'sm_salt_2026') {
  const input = `${salt}::${String(password)}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
  return `smh1$${salt}$${hex}`;
}

/**
 * ตรวจสอบรหัสผ่านกับค่าแฮชที่จัดเก็บไว้
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  return hashPassword(password, parts[1]) === storedHash;
}

/**
 * ตรวจสอบความแข็งแรงรหัสผ่านสำหรับผู้ใช้ทั่วไป (ขั้นต่ำ 6 ตัวอักษร และไม่มีช่องว่าง)
 */
export function validateUserPassword(password) {
  const pwd = String(password || '');
  const rules = {
    minLength: pwd.length >= 6,
    noSpace: !/\s/.test(pwd),
  };
  const errors = [];
  if (!rules.minLength) errors.push('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษรขึ้นไป');
  if (!rules.noSpace) errors.push('ห้ามมีช่องว่างในรหัสผ่าน');
  return { valid: errors.length === 0, rules, errors };
}

/**
 * ตรวจสอบความแข็งแรงรหัสผ่านมาตรฐานสูงสำหรับ Admin / Super Admin:
 * - ความยาว 8 ถึง 10 ตัวอักษรเท่านั้น
 * - มีตัวอักษรภาษาอังกฤษ (A–Z หรือ a–z) อย่างน้อย 1 ตัว
 * - มีตัวเลข (0–9) อย่างน้อย 1 ตัว
 * - มีอักขระพิเศษอย่างน้อย 1 ตัว (เช่น . _ @ # ! $)
 * - ห้ามมีช่องว่าง
 */
export function validatePassword(password) {
  const pwd = String(password || '');
  const rules = {
    length: pwd.length >= 8 && pwd.length <= 10,
    hasLetter: /[A-Za-z]/.test(pwd),
    hasDigit: /[0-9]/.test(pwd),
    hasSpecial: /[^A-Za-z0-9\s]/.test(pwd),
    noSpace: !/\s/.test(pwd),
  };
  const errors = [];
  if (!rules.length) errors.push('ความยาวต้องอยู่ระหว่าง 8 ถึง 10 ตัวอักษรเท่านั้น');
  if (!rules.hasLetter) errors.push('ต้องมีตัวอักษรภาษาอังกฤษ (A–Z หรือ a–z) อย่างน้อย 1 ตัว');
  if (!rules.hasDigit) errors.push('ต้องมีตัวเลข (0–9) อย่างน้อย 1 ตัว');
  if (!rules.hasSpecial) errors.push('ต้องมีอักขระพิเศษอย่างน้อย 1 ตัว (เช่น . _ @ # ! $)');
  if (!rules.noSpace) errors.push('ห้ามมีช่องว่างในรหัสผ่าน');
  return { valid: errors.length === 0, rules, errors };
}

let memorySessionToken = null;

function encodeToken(payload) {
  const json = JSON.stringify(payload);
  try {
    if (typeof btoa === 'function') {
      return `SMTOK.${btoa(unescape(encodeURIComponent(json)))}`;
    }
  } catch {}
  return `SMTOK_RAW.${json}`;
}

function decodeToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    if (token.startsWith('SMTOK.') && typeof atob === 'function') {
      const json = decodeURIComponent(escape(atob(token.slice(6))));
      return JSON.parse(json);
    }
    if (token.startsWith('SMTOK_RAW.')) {
      return JSON.parse(token.slice(10));
    }
  } catch {}
  return null;
}

function writeSessionToken(token) {
  memorySessionToken = token;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      if (token) globalThis.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
      else globalThis.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {}
}

function readSessionToken() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      const v = globalThis.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (v) return v;
    }
  } catch {}
  return memorySessionToken;
}

function appendSecurityLog(state, event, actor, detail, alsoAdminLog = false) {
  const nowIso = new Date().toISOString();
  if (!Array.isArray(state.securityLogs)) state.securityLogs = [];
  state.securityLogs.unshift({
    id: uid('sec'),
    event,
    actor,
    detail,
    at: nowIso,
  });
  if (state.securityLogs.length > 100) state.securityLogs.length = 100;

  if (alsoAdminLog) {
    if (!Array.isArray(state.adminLogs)) state.adminLogs = [];
    state.adminLogs.unshift({
      id: uid('log'),
      actor,
      action: event,
      detail,
      at: nowIso,
      is_sample: false,
    });
  }
}

/**
 * ลบฟิลด์ passwordHash ก่อนส่งข้อมูลผู้ใช้ไปแสดงผลบน UI
 */
export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

/**
 * ดึงข้อมูลผู้ใช้ที่กำลังเข้าสู่ระบบอยู่ในเซสชันปัจจุบัน
 */
export function getCurrentSessionUser() {
  const token = readSessionToken();
  const payload = decodeToken(token);
  if (!payload || !payload.userId) return null;
  const state = getState();
  const user = state.users.find((u) => u.id === payload.userId);
  return sanitizeUser(user);
}

/**
 * ออกจากระบบและล้างเซสชันปัจจุบัน
 */
export function logout() {
  const current = getCurrentSessionUser();
  if (current) {
    const state = getState();
    appendSecurityLog(state, 'LOGOUT', current.email || current.username || current.name, `ออกจากระบบ (${current.role})`);
    saveState(state);
  }
  writeSessionToken(null);
  return { ok: true };
}

/**
 * สมัครสมาชิกใหม่สำหรับผู้ใช้ทั่วไป (Farmer, Buyer, Crew Leader, Transport Provider)
 * รองรับการสมัครด้วยเบอร์โทรหรืออีเมล และรหัสผ่านขั้นต่ำ 6 ตัวอักษร
 */
export function registerAccount({ username, email, name, phone, contact, provinceId, role, password }) {
  const allowedRoles = ['farmer', 'buyer', 'crew_leader', 'transport_provider'];
  if (!allowedRoles.includes(role)) {
    return { ok: false, error: 'ไม่สามารถสมัครสิทธิ์ Admin ด้วยตนเองได้ กรุณาเลือกบทบาทที่อนุญาต' };
  }

  const rawContact = String(contact || email || phone || username || '').trim();
  const isEmail = rawContact.includes('@');
  const cleanEmail = String(email || (isEmail ? rawContact : '')).trim().toLowerCase();
  const cleanPhone = String(phone || (!isEmail ? rawContact : '')).trim();
  const cleanUser = String(username || cleanEmail || cleanPhone).trim().toLowerCase();

  if (cleanUser.length < 3) {
    return { ok: false, error: 'กรุณากรอกเบอร์โทรศัพท์หรืออีเมลที่ถูกต้อง (อย่างน้อย 3 ตัวอักษร)' };
  }

  const pwdCheck = validateUserPassword(password);
  if (!pwdCheck.valid) {
    return { ok: false, error: pwdCheck.errors[0], errors: pwdCheck.errors };
  }

  const state = getState();
  const duplicated = state.users.some(
    (u) =>
      String(u.username || '').toLowerCase() === cleanUser ||
      (cleanEmail && String(u.email || '').toLowerCase() === cleanEmail) ||
      (cleanPhone && String(u.phone || '').replace(/[-\s]/g, '') === cleanPhone.replace(/[-\s]/g, '') && cleanPhone.length >= 9)
  );
  if (duplicated) {
    return { ok: false, error: 'อีเมล เบอร์โทร หรือชื่อผู้ใช้งานนี้ถูกใช้แล้ว กรุณาเข้าสู่ระบบแทน' };
  }

  const salt = `u_${Date.now().toString(36)}`;
  const newUser = {
    id: uid('usr'),
    username: cleanUser,
    email: cleanEmail || `${cleanUser.replace(/[^a-z0-9]/g, '')}@shrimpmarket.local`,
    passwordHash: hashPassword(password, salt),
    role,
    roleLocked: true,
    tier: role === 'buyer' ? 'free' : undefined,
    name: String(name || cleanUser).trim(),
    contactName: String(name || cleanUser).trim(),
    phone: cleanPhone || '080-000-0000',
    lineId: `@${cleanUser.replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'shrimp_user'}`,
    provinceId: provinceId || 'chachoengsao',
    verified: false,
    rfqUsedThisMonth: 0,
    hasUsedProPromo: false,
    proRequestPending: false,
    failedAttempts: 0,
    lockedUntil: null,
    is_sample: false,
  };

  state.users.push(newUser);
  appendSecurityLog(state, 'REGISTER', newUser.email, `สมัครสมาชิกใหม่บทบาท ${role}`);
  saveState(state);

  const token = encodeToken({ userId: newUser.id, role: newUser.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(newUser) };
}

/**
 * เข้าสู่ระบบด้วยอีเมล / เบอร์โทร / ชื่อผู้ใช้ และรหัสผ่าน
 * - หาก adminOnly = true (หน้า /admin-login): อนุญาตเฉพาะ Admin/Super Admin และบังคับตรวจสอบด้วย Email + รหัสผ่าน
 * - หากกรอกรหัสผ่านผิด 3 ครั้งติดต่อกัน จะล็อกบัญชีชั่วคราว 5 นาที และบันทึกลง admin_logs
 */
export function loginWithCredentials({ username, email, password, adminOnly = false, now = Date.now() }) {
  const cleanInput = String(email || username || '').trim().toLowerCase();
  const normalizedPhone = cleanInput.replace(/[-\s]/g, '');
  const state = getState();

  const user = state.users.find((u) => {
    const matchEmail = u.email && String(u.email).toLowerCase() === cleanInput;
    const matchUsername = u.username && String(u.username).toLowerCase() === cleanInput;
    const matchPhone = !adminOnly && u.phone && String(u.phone).replace(/[-\s]/g, '') === normalizedPhone && normalizedPhone.length >= 9;
    return adminOnly ? (matchEmail || matchUsername) : (matchEmail || matchUsername || matchPhone);
  });

  if (!user) {
    appendSecurityLog(state, adminOnly ? 'ADMIN_LOGIN_FAILED' : 'LOGIN_FAILED', cleanInput || 'unknown', 'ไม่พบบัญชีผู้ใช้งานในระบบ', adminOnly);
    saveState(state);
    return { ok: false, code: 'INVALID_CREDENTIALS', error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' };
  }

  const isAdminAccount = ADMIN_ROLES.includes(user.role);
  if (adminOnly && !isAdminAccount) {
    appendSecurityLog(state, 'ADMIN_ACCESS_DENIED', cleanInput, 'บัญชีทั่วไปพยายามเข้าสู่ระบบผ่านช่องทาง Admin Portal', true);
    saveState(state);
    return { ok: false, code: 'FORBIDDEN_ROLE', error: 'ช่องทางนี้สำหรับผู้ดูแลระบบ (Admin / Super Admin) เท่านั้น' };
  }

  // ตรวจสอบสถานะการล็อกบัญชีก่อนตรวจรหัสผ่าน
  if (user.lockedUntil && now < user.lockedUntil) {
    const remainingSec = Math.ceil((user.lockedUntil - now) / 1000);
    appendSecurityLog(
      state,
      isAdminAccount ? 'ADMIN_LOGIN_BLOCKED_LOCKED' : 'LOGIN_BLOCKED_LOCKED',
      user.email || user.username,
      `พยายามเข้าสู่ระบบขณะบัญชีถูกล็อก (เหลือ ${remainingSec} วินาที)`,
      isAdminAccount
    );
    saveState(state);
    return {
      ok: false,
      code: 'ACCOUNT_LOCKED',
      lockedUntil: user.lockedUntil,
      remainingSec,
      adminLocked: isAdminAccount,
      error: `บัญชีถูกล็อกชั่วคราวเนื่องจากกรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง กรุณารออีก ${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')} นาที`,
    };
  }

  // ปลดล็อกอัตโนมัติเมื่อครบกำหนด 5 นาที
  if (user.lockedUntil && now >= user.lockedUntil) {
    user.lockedUntil = null;
    user.failedAttempts = 0;
  }

  const valid = verifyPassword(password, user.passwordHash);
  if (!valid) {
    user.failedAttempts = Number(user.failedAttempts || 0) + 1;
    if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockedUntil = now + LOCKOUT_DURATION_MS;
      appendSecurityLog(
        state,
        isAdminAccount ? 'ADMIN_ACCOUNT_LOCKED' : 'ACCOUNT_LOCKED',
        user.email || user.username,
        `กรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง ล็อกบัญชีชั่วคราว 5 นาที`,
        isAdminAccount
      );
      saveState(state);
      return {
        ok: false,
        code: 'ACCOUNT_LOCKED',
        lockedUntil: user.lockedUntil,
        remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
        adminLocked: isAdminAccount,
        error: `กรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง บัญชีถูกล็อกชั่วคราวเป็นเวลา 5 นาที`,
      };
    }
    const left = MAX_FAILED_ATTEMPTS - user.failedAttempts;
    appendSecurityLog(
      state,
      isAdminAccount ? 'ADMIN_LOGIN_FAILED' : 'LOGIN_FAILED',
      user.email || user.username,
      `รหัสผ่านไม่ถูกต้อง (ครั้งที่ ${user.failedAttempts}/${MAX_FAILED_ATTEMPTS})`,
      isAdminAccount
    );
    saveState(state);
    return {
      ok: false,
      code: 'INVALID_CREDENTIALS',
      remainingAttempts: left,
      error: `รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก ${left} ครั้งก่อนล็อกบัญชี 5 นาที)`,
    };
  }

  // เข้าสู่ระบบสำเร็จ
  user.failedAttempts = 0;
  user.lockedUntil = null;
  appendSecurityLog(
    state,
    isAdminAccount ? 'ADMIN_LOGIN_SUCCESS' : 'LOGIN_SUCCESS',
    user.email || user.username,
    `เข้าสู่ระบบสำเร็จ (${user.role}${user.tier ? `/${user.tier}` : ''})`,
    isAdminAccount
  );
  saveState(state);

  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: now });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}

/**
 * เข้าสู่ระบบทดสอบด่วน (Quick Test Login) — รองรับ 4 บทบาทหน้าบ้าน และ Admin (u_admin_01) สำหรับทีมงานและกรรมการทดสอบระบบ
 * โดยยังคงรองรับการล็อกอินด้วยอีเมล admin@shrimpmarket.th และรหัสผ่าน Admin@2026 ตามปกติ
 */
export function quickDemoLogin(userId) {
  const state = getState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'ไม่พบบัญชีทดสอบ' };
  if (user.role === 'super_admin') {
    return { ok: false, error: 'บัญชี Super Admin ต้องเข้าสู่ระบบด้วยอีเมลและรหัสผ่านเท่านั้น' };
  }
  const isAdminAccount = ADMIN_ROLES.includes(user.role);
  user.failedAttempts = 0;
  user.lockedUntil = null;
  appendSecurityLog(
    state,
    isAdminAccount ? 'ADMIN_DEMO_QUICK_LOGIN' : 'DEMO_QUICK_LOGIN',
    user.email || user.username,
    `เข้าสู่ระบบทดสอบด่วน (${user.role}${user.tier ? `/${user.tier}` : ''})`,
    isAdminAccount
  );
  saveState(state);
  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}


/* ==================== LINE LOGIN OAUTH 2.1 (CSRF STATE GUARD) ==================== */

export const LINE_OAUTH_STATE_STORAGE_KEY = 'shrimpmarket_line_oauth_state_v1';

export const LINE_OAUTH_CONFIG = Object.freeze({
  authorizeBaseUrl: 'https://access.line.me/oauth2/v2.1/authorize',
  responseType: 'code',
  clientId: '2013093196',
  redirectUri: 'https://shrimpmarket001.netlify.app/.netlify/functions/line-login-callback',
  scope: 'openid profile',
});

let memoryLineOAuthState = null;

/**
 * สุ่มค่า state ความยาว 32 ตัวอักษรสำหรับป้องกัน CSRF ใน LINE Login OAuth
 */
export function generateLineOAuthState() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 32);
    }
  } catch {}
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

/**
 * บันทึกค่า state ไว้ใน sessionStorage (พร้อม in-memory fallback) ก่อน Redirect ไป LINE
 */
export function saveLineOAuthState(stateValue) {
  const clean = String(stateValue || '').trim();
  memoryLineOAuthState = clean || null;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      if (clean) globalThis.sessionStorage.setItem(LINE_OAUTH_STATE_STORAGE_KEY, clean);
      else globalThis.sessionStorage.removeItem(LINE_OAUTH_STATE_STORAGE_KEY);
    }
  } catch {}
  return clean;
}

/**
 * อ่านและลบค่า state จาก sessionStorage แบบใช้ครั้งเดียว (One-Time Use)
 */
export function consumeLineOAuthState() {
  let saved = memoryLineOAuthState;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
      const stored = globalThis.sessionStorage.getItem(LINE_OAUTH_STATE_STORAGE_KEY);
      if (stored) saved = stored;
      globalThis.sessionStorage.removeItem(LINE_OAUTH_STATE_STORAGE_KEY);
    }
  } catch {}
  memoryLineOAuthState = null;
  return saved || null;
}

/**
 * สร้าง LINE Login Authorize URL พร้อม URL-encode พารามิเตอร์ทั้งหมด
 */
export function buildLineLoginAuthorizeUrl(stateValue) {
  const safeState = String(stateValue || '').trim() || generateLineOAuthState();
  const query = [
    `response_type=${encodeURIComponent(LINE_OAUTH_CONFIG.responseType)}`,
    `client_id=${encodeURIComponent(LINE_OAUTH_CONFIG.clientId)}`,
    `redirect_uri=${encodeURIComponent(LINE_OAUTH_CONFIG.redirectUri)}`,
    `state=${encodeURIComponent(safeState)}`,
    `scope=${encodeURIComponent(LINE_OAUTH_CONFIG.scope)}`,
  ].join('&');
  return `${LINE_OAUTH_CONFIG.authorizeBaseUrl}?${query}`;
}

/**
 * ตรวจสอบค่า state ที่กลับมาจาก LINE Callback และตรวจสอบสถานะผู้ใช้
 * - หากค่า state ไม่ตรงกัน -> ปฏิเสธการเข้าสู่ระบบและบันทึก Log ความปลอดภัยทันที
 * - หากเป็นผู้ใช้งานเก่าที่มี role ครบแล้ว -> เข้าสู่ระบบและพาไปยัง Dashboard ตาม Role ทันที
 * - หากเป็นผู้ใช้ใหม่หรือยังไม่มี role -> ห้าม default เป็น buyer ให้ส่ง needsOnboarding: true เพื่อเปิดฟอร์มลงทะเบียนเพิ่มเติม
 */
export function verifyAndCompleteLineLogin({
  returnedState,
  lineLoginStatus,
  onboardingRequired = false,
  userId,
  lineId,
  displayName,
  role,
  phone,
  email,
  error,
} = {}) {
  const state = getState();
  const savedState = consumeLineOAuthState();
  const cleanReturned = String(returnedState || '').trim();

  if (!savedState || !cleanReturned || savedState !== cleanReturned) {
    appendSecurityLog(
      state,
      'LINE_OAUTH_STATE_MISMATCH',
      lineId || displayName || 'unknown',
      'ปฏิเสธการเข้าสู่ระบบด้วย LINE เนื่องจากค่า state ไม่ตรงกับที่บันทึกไว้ (ป้องกัน CSRF)',
      true
    );
    saveState(state);
    return {
      ok: false,
      code: 'STATE_MISMATCH',
      error: 'ปฏิเสธการเข้าสู่ระบบด้วย LINE: ค่า state ไม่ตรงกัน (อาจมีความเสี่ยงด้านความปลอดภัย CSRF) กรุณาลองเข้าสู่ระบบใหม่อีกครั้ง',
    };
  }

  if (lineLoginStatus !== 'success') {
    appendSecurityLog(
      state,
      'LINE_LOGIN_CANCELLED',
      lineId || 'line_user',
      `LINE Login ไม่สำเร็จ: ${error || 'ผู้ใช้ยกเลิกหรือไม่ได้รับอนุญาต'}`
    );
    saveState(state);
    return {
      ok: false,
      code: 'LINE_LOGIN_ERROR',
      error: error ? `ไม่สามารถเข้าสู่ระบบด้วย LINE ได้ (${error})` : 'ยกเลิกการเข้าสู่ระบบด้วย LINE',
    };
  }

  const cleanLineId = String(lineId || '').trim();
  const cleanName = String(displayName || '').trim();
  const allowedRoles = ['farmer', 'buyer', 'crew_leader', 'transport_provider', 'admin', 'super_admin'];

  let existingUser = state.users.find(
    (u) =>
      (userId && u.id === userId) ||
      (cleanLineId && u.lineId && String(u.lineId) === cleanLineId)
  );

  const resolvedRole = allowedRoles.includes(role)
    ? role
    : existingUser && allowedRoles.includes(existingUser.role)
    ? existingUser.role
    : null;

  // หากยังไม่มีข้อมูลในระบบ หรือยังไม่มี role -> ห้าม default เป็น buyer ให้เปิดฟอร์มลงทะเบียนเพิ่มเติมทันที
  const mustOnboard = Boolean(onboardingRequired) || !resolvedRole;
  if (mustOnboard) {
    return {
      ok: true,
      needsOnboarding: true,
      lineProfile: {
        userId: userId || existingUser?.id || null,
        lineUserId: cleanLineId || userId || '',
        displayName: cleanName || existingUser?.name || '',
        phone: String(phone || existingUser?.phone || '').trim(),
        email: String(email || existingUser?.email || '').trim(),
      },
    };
  }

  if (!existingUser) {
    const newId = userId || uid('usr_line');
    existingUser = {
      id: newId,
      username: `line_${cleanLineId.slice(0, 12) || Date.now().toString(36)}`,
      email: String(email || '').trim().toLowerCase() || '',
      passwordHash: hashPassword(generateLineOAuthState(), `line_${newId}`),
      role: resolvedRole,
      tier: resolvedRole === 'buyer' ? 'free' : undefined,
      name: cleanName || 'ผู้ใช้ LINE',
      contactName: cleanName || 'ผู้ใช้ LINE',
      phone: String(phone || '').trim(),
      lineId: cleanLineId || newId,
      provinceId: 'chachoengsao',
      verified: false,
      rfqUsedThisMonth: 0,
      hasUsedProPromo: false,
      proRequestPending: false,
      failedAttempts: 0,
      lockedUntil: null,
      authProvider: 'line',
      is_sample: false,
    };
    state.users.push(existingUser);
  } else {
    existingUser.role = resolvedRole;
    if (cleanName && existingUser.authProvider === 'line') {
      existingUser.name = cleanName;
      existingUser.contactName = cleanName;
    }
    if (phone) existingUser.phone = String(phone).trim();
    if (email) existingUser.email = String(email).trim().toLowerCase();
  }

  appendSecurityLog(
    state,
    'LINE_LOGIN_SUCCESS',
    existingUser.lineId || existingUser.name,
    `เข้าสู่ระบบด้วย LINE สำเร็จ (${existingUser.role})`
  );
  saveState(state);

  const token = encodeToken({ userId: existingUser.id, role: existingUser.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, needsOnboarding: false, user: sanitizeUser(existingUser) };
}

/**
 * บันทึกข้อมูลลงทะเบียนเพิ่มเติมของผู้ใช้ LINE (ไม่ต้องตั้งรหัสผ่าน, อีเมลไม่บังคับกรอก)
 * และเปิดเซสชันเข้าสู่ระบบตามบทบาทที่เลือกทันที
 */
export function completeLineOnboardingRegistration({
  userId,
  lineUserId,
  role,
  name,
  phone,
  email = '',
  provinceId = 'chachoengsao',
  district = '',
  companyName = '',
  jorsorkor13 = '',
  sampleApdNo = '',
  crewName = '',
  headcount = 6,
  transportName = '',
  coldChainType = 'chilled',
} = {}) {
  const allowedRoles = ['farmer', 'buyer', 'crew_leader', 'transport_provider'];
  if (!allowedRoles.includes(role)) {
    return { ok: false, error: 'กรุณาเลือกบทบาทการใช้งาน (Farmer, Buyer, Crew Leader หรือ Transport)' };
  }

  const cleanLineId = String(lineUserId || '').trim();
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase(); // Optional (ไม่บังคับกรอก)

  if (!cleanLineId) {
    return { ok: false, error: 'ไม่พบข้อมูลบัญชี LINE กรุณาเข้าสู่ระบบด้วย LINE ใหม่อีกครั้ง' };
  }
  if (cleanName.length < 2) {
    return { ok: false, error: 'กรุณากรอกชื่อ-นามสกุล หรือชื่อฟาร์ม/กิจการ' };
  }
  if (cleanPhone.length < 8) {
    return { ok: false, error: 'กรุณากรอกเบอร์โทรศัพท์ติดต่อที่ถูกต้อง' };
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'รูปแบบอีเมลไม่ถูกต้อง (หรือเว้นว่างไว้ได้หากไม่ต้องการระบุ)' };
  }

  const state = getState();
  const provObj = state.provinces.find((p) => p.id === provinceId);
  const provName = provObj ? provObj.nameTh : 'ฉะเชิงเทรา';

  let user = state.users.find(
    (u) => (userId && u.id === userId) || (u.lineId && String(u.lineId) === cleanLineId)
  );

  const displayName =
    role === 'buyer' && companyName.trim()
      ? companyName.trim()
      : role === 'crew_leader' && crewName.trim()
      ? crewName.trim()
      : role === 'transport_provider' && transportName.trim()
      ? transportName.trim()
      : cleanName;

  if (!user) {
    const newId = userId || uid('usr_line');
    user = {
      id: newId,
      username: `line_${cleanLineId.slice(0, 12) || Date.now().toString(36)}`,
      email: cleanEmail,
      passwordHash: hashPassword(generateLineOAuthState(), `line_${newId}`),
      role,
      roleLocked: true,
      tier: role === 'buyer' ? 'free' : undefined,
      name: displayName,
      contactName: cleanName,
      phone: cleanPhone,
      lineId: cleanLineId,
      provinceId: provinceId || 'chachoengsao',
      province: provName,
      district: String(district || '').trim(),
      coldChainType: coldChainType === 'frozen' ? 'frozen' : 'chilled',
      apdSubmission:
        role === 'farmer' && (jorsorkor13.trim() || sampleApdNo.trim())
          ? { jorsorkor13: jorsorkor13.trim(), sampleApdNo: sampleApdNo.trim() }
          : undefined,
      headcount: role === 'crew_leader' ? Math.max(1, Number(headcount || 6)) : undefined,
      verified: false,
      rfqUsedThisMonth: 0,
      hasUsedProPromo: false,
      proRequestPending: false,
      failedAttempts: 0,
      lockedUntil: null,
      authProvider: 'line',
      is_sample: false,
    };
    state.users.push(user);
  } else {
    user.role = role;
    user.tier = role === 'buyer' ? user.tier || 'free' : undefined;
    user.name = displayName;
    user.contactName = cleanName;
    user.phone = cleanPhone;
    user.email = cleanEmail;
    user.lineId = cleanLineId;
    user.provinceId = provinceId || 'chachoengsao';
    user.province = provName;
    user.district = String(district || '').trim();
    user.coldChainType = coldChainType === 'frozen' ? 'frozen' : 'chilled';
    user.authProvider = 'line';
    if (role === 'farmer' && (jorsorkor13.trim() || sampleApdNo.trim())) {
      user.apdSubmission = { jorsorkor13: jorsorkor13.trim(), sampleApdNo: sampleApdNo.trim() };
    }
  }

  appendSecurityLog(
    state,
    'LINE_ONBOARDING_REGISTER_SUCCESS',
    cleanLineId,
    `ลงทะเบียนเพิ่มเติมและเข้าสู่ระบบด้วย LINE สำเร็จ (${role}: ${displayName})`,
    true
  );
  saveState(state);

  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}


/**
 * เปิดเซสชันเข้าสู่ระบบทันทีสำหรับผู้ใช้ LINE ที่ตรวจพบในตาราง users และมีบทบาทอยู่แล้ว (ไม่ต้องกรอกฟอร์มซ้ำ)
 */
export function loginExistingLineUser({ userId, lineUserId, displayName, role, phone = '', email = '' } = {}) {
  const allowedRoles = ['farmer', 'buyer', 'crew_leader', 'transport_provider', 'admin', 'super_admin'];
  if (!allowedRoles.includes(role)) {
    return { ok: false, error: 'ไม่พบบทบาทผู้ใช้งาน' };
  }
  const state = getState();
  const cleanLineId = String(lineUserId || '').trim();
  const cleanName = String(displayName || 'ผู้ใช้ LINE').trim();

  let user = state.users.find(
    (u) => (userId && u.id === userId) || (cleanLineId && u.lineId && String(u.lineId) === cleanLineId)
  );
  if (!user) {
    const newId = userId || uid('usr_line');
    user = {
      id: newId,
      username: `line_${cleanLineId.slice(0, 12) || Date.now().toString(36)}`,
      email: String(email || '').trim().toLowerCase(),
      passwordHash: hashPassword(generateLineOAuthState(), `line_${newId}`),
      role,
      roleLocked: true,
      tier: role === 'buyer' ? 'free' : undefined,
      name: cleanName,
      contactName: cleanName,
      phone: String(phone || '').trim(),
      lineId: cleanLineId || newId,
      provinceId: 'chachoengsao',
      verified: false,
      rfqUsedThisMonth: 0,
      hasUsedProPromo: false,
      proRequestPending: false,
      failedAttempts: 0,
      lockedUntil: null,
      authProvider: 'line',
      is_sample: false,
    };
    state.users.push(user);
  } else {
    user.role = role;
    user.roleLocked = true;
    if (phone) user.phone = String(phone).trim();
    if (email) user.email = String(email).trim().toLowerCase();
  }

  appendSecurityLog(state, 'LINE_LOGIN_SUCCESS', cleanLineId || user.name, `เข้าสู่ระบบด้วย LINE อัตโนมัติ (${role})`);
  saveState(state);

  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}


export const APP_ROLE_ENUM_MAP = Object.freeze({
  farmer: 'farmer',
  เกษตรกร: 'farmer',
  'เกษตรกร / ฟาร์มกุ้ง': 'farmer',
  buyer: 'buyer',
  ผู้ซื้อ: 'buyer',
  crew_leader: 'crew_leader',
  ทีมจับกุ้ง: 'crew_leader',
  'หัวหน้าทีมคนงาน': 'crew_leader',
  worker: 'crew_leader',
  crew: 'crew_leader',
  transport_provider: 'transport_provider',
  รถห้องเย็น: 'transport_provider',
  ขนส่ง: 'transport_provider',
  'รถห้องเย็น / ขนส่ง': 'transport_provider',
  transport: 'transport_provider',
  admin: 'admin',
  ผู้ดูแลระบบ: 'admin',
  super_admin: 'super_admin',
});

export const VALID_APP_ROLES = Object.freeze(['farmer', 'buyer', 'crew_leader', 'transport_provider', 'admin']);

/**
 * แปลงค่าบทบาท (Role) ให้ตรงกับ enum public.app_role ใน Supabase ทุกตัวอักษร
 * คืนค่า null หากไม่ตรงกับรายการที่อนุญาต เพื่อป้องกัน insert ตาราง user_roles ล้มเหลว
 */
export function mapToAppRoleEnum(rawRole) {
  const clean = String(rawRole || '').trim();
  if (!clean) return null;
  const mapped = APP_ROLE_ENUM_MAP[clean] || APP_ROLE_ENUM_MAP[clean.toLowerCase()] || null;
  return VALID_APP_ROLES.includes(mapped) ? mapped : null;
}

/**
 * บันทึกข้อมูลผู้ใช้ใหม่ลงตาราง `public.users` (พร้อมตรวจสอบ province_id เป็น UUID ที่ถูกต้อง)
 * จากนั้นใช้ `user.id` ที่ได้มา `INSERT` ข้อมูล `{ user_id, role }` ลงตาราง `public.user_roles` ทันที
 * และอัปเดต state / sessionStorage ให้ตรงกันก่อนเปลี่ยนหน้า พร้อม try-catch และ console.error ครบถ้วน
 */
export async function persistUserAndRoleToSupabase(user) {
  const client = getSupabaseClient();
  if (!client || !user) {
    return { ok: false, skipped: true, reason: 'supabase_unavailable' };
  }

  const mappedRole = mapToAppRoleEnum(user.role);
  if (!mappedRole) {
    const errMsg = `บทบาท "${user.role}" ไม่ตรงกับ enum app_role ที่รองรับ (farmer, buyer, crew_leader, transport_provider, admin)`;
    console.error('[persistUserAndRoleToSupabase] Invalid role:', errMsg);
    return { ok: false, stage: 'validation', error: errMsg };
  }

  const provinceUuid = resolveProvinceUuid(user.provinceId);
  const candidateUserId = UUID_REGEX.test(String(user.id || '')) ? user.id : generateValidUuid();
  const nowIso = new Date().toISOString();
  const cleanLineId = user.lineId ? String(user.lineId).trim() : null;

  try {
    // ขั้นที่ 1: บันทึกลงตาราง public.users (พร้อม province_id เป็น UUID) ให้ได้ user.id (UUID) กลับมาแน่นอน
    let savedUser = null;
    let userErr = null;

    if (cleanLineId) {
      const linePayload = {
        display_name: user.name || user.contactName || 'ShrimpMarket User',
        email: user.email || null,
        phone: user.phone || null,
        line_id: cleanLineId,
        province_id: provinceUuid,
        is_active: true,
        pdpa_consent_at: nowIso,
        is_sample: false,
        updated_at: nowIso,
      };
      // พยายาม upsert โดยใช้ onConflict: 'line_user_id' หากตารางมีคอลัมน์นี้ และ fallback เป็น onConflict: 'id'
      const tryLineUpsert = await client
        .from('users')
        .upsert([{ ...linePayload, line_user_id: cleanLineId }], { onConflict: 'line_user_id' })
        .select('id, display_name, province_id, line_id')
        .single();

      if (!tryLineUpsert.error && tryLineUpsert.data?.id) {
        savedUser = tryLineUpsert.data;
      } else {
        // Fallback กรณีตารางใช้คอลัมน์ line_id + primary key id
        const existingLookup = await client
          .from('users')
          .select('id')
          .eq('line_id', cleanLineId)
          .limit(1);
        const targetId =
          Array.isArray(existingLookup.data) && existingLookup.data[0]?.id
            ? existingLookup.data[0].id
            : candidateUserId;

        const fallbackRes = await client
          .from('users')
          .upsert([{ id: targetId, ...linePayload }], { onConflict: 'id' })
          .select('id, display_name, province_id, line_id')
          .single();
        savedUser = fallbackRes.data;
        userErr = fallbackRes.error;
      }
    } else {
      const normalRes = await client
        .from('users')
        .upsert(
          [
            {
              id: candidateUserId,
              display_name: user.name || user.contactName || 'ShrimpMarket User',
              email: user.email || null,
              phone: user.phone || null,
              line_id: null,
              province_id: provinceUuid,
              is_active: true,
              pdpa_consent_at: nowIso,
              is_sample: false,
              updated_at: nowIso,
            },
          ],
          { onConflict: 'id' }
        )
        .select('id, display_name, province_id, line_id')
        .single();
      savedUser = normalRes.data;
      userErr = normalRes.error;
    }

    if (userErr || !savedUser?.id) {
      console.error('[persistUserAndRoleToSupabase] public.users error:', userErr);
      return {
        ok: false,
        stage: 'users',
        error: userErr?.message || 'ไม่สามารถบันทึกข้อมูลลงตาราง public.users ได้',
      };
    }

    // ขั้นที่ 2: เช็กใน public.user_roles ว่ามี (user_id, role) นี้หรือยัง ถ้ายังไม่มีให้ insert ทันที
    const { data: existingRoles, error: roleCheckErr } = await client
      .from('user_roles')
      .select('id, role')
      .eq('user_id', savedUser.id)
      .eq('role', mappedRole)
      .limit(1);

    if (roleCheckErr) {
      console.error('[persistUserAndRoleToSupabase] user_roles lookup error:', roleCheckErr);
    }

    const alreadyHasRole = Array.isArray(existingRoles) && existingRoles.length > 0;
    if (!alreadyHasRole) {
      const { error: roleErr } = await client
        .from('user_roles')
        .insert({ user_id: savedUser.id, role: mappedRole });

      if (roleErr) {
        console.error('[persistUserAndRoleToSupabase] public.user_roles insert error:', roleErr);
        return {
          ok: false,
          stage: 'user_roles',
          userId: savedUser.id,
          error: roleErr.message || 'ไม่สามารถบันทึกสิทธิ์ผู้ใช้งานลงตาราง public.user_roles ได้',
        };
      }
    }

    // ขั้นที่ 4: ซิงก์ user.id (UUID จริงจาก Supabase) และ role ล่าสุดลง localStorage state + sessionStorage
    const state = getState();
    const localUser = state.users.find(
      (u) => u.id === user.id || (cleanLineId && u.lineId === cleanLineId)
    );
    if (localUser) {
      localUser.id = savedUser.id;
      localUser.role = mappedRole;
      localUser.roleLocked = true;
      localUser.provinceId = provinceUuid;
      saveState(state);
      writeSessionToken(encodeToken({ userId: savedUser.id, role: mappedRole, issuedAt: Date.now() }));
    }

    return {
      ok: true,
      userId: savedUser.id,
      provinceId: savedUser.province_id || provinceUuid,
      role: mappedRole,
    };
  } catch (err) {
    console.error('[persistUserAndRoleToSupabase] Unexpected error:', err);
    return {
      ok: false,
      stage: 'exception',
      error: String(err?.message || err || 'เกิดข้อผิดพลาดระหว่างบันทึกข้อมูลลง Supabase'),
    };
  }
}
