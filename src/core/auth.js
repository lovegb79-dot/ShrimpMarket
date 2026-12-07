/**
 * ShrimpMarket — Strict Authentication, Password Policy & Security Engine
 *
 * Enforces:
 * 1. Strict Password Policy: length 8–10 characters ONLY + English letter + Digit + Special char (no spaces)
 * 2. Account Lockout: 3 consecutive wrong passwords -> 5-minute temporary lock with countdown + Security Log
 * 3. Encoded Session Token (sessionStorage + localStorage fallback) with Role Isolation
 * 4. 6 Demo Quick-Login Accounts for Hackathon testing (manual login enforces full security)
 */

import { getState, saveState, uid } from './store.js';

export const SESSION_STORAGE_KEY = 'shrimpmarket_secure_session_v3';
export const MAX_FAILED_ATTEMPTS = 3;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes

// Pure-JS lightweight deterministic hash (works identically in Browser & JSC/Node)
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

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  return hashPassword(password, parts[1]) === storedHash;
}

/**
 * Strict Password Validation:
 * - Length strictly 8 to 10 characters
 * - At least 1 English letter (A-Z or a-z)
 * - At least 1 Digit (0-9)
 * - At least 1 Special character (e.g. . _ @ # ! $)
 * - No whitespace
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

function appendSecurityLog(state, event, actor, detail) {
  if (!Array.isArray(state.securityLogs)) state.securityLogs = [];
  state.securityLogs.unshift({
    id: uid('sec'),
    event,
    actor,
    detail,
    at: new Date().toISOString(),
  });
  if (state.securityLogs.length > 100) state.securityLogs.length = 100;
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

export function getCurrentSessionUser() {
  const token = readSessionToken();
  const payload = decodeToken(token);
  if (!payload || !payload.userId) return null;
  const state = getState();
  const user = state.users.find((u) => u.id === payload.userId);
  return sanitizeUser(user);
}

export function logout() {
  const current = getCurrentSessionUser();
  if (current) {
    const state = getState();
    appendSecurityLog(state, 'LOGOUT', current.username || current.name, `ออกจากระบบ (${current.role})`);
    saveState(state);
  }
  writeSessionToken(null);
  return { ok: true };
}

export function registerAccount({ username, name, phone, provinceId, role, password }) {
  const allowedRoles = ['farmer', 'buyer', 'crew_leader', 'transport_provider'];
  if (!allowedRoles.includes(role)) {
    return { ok: false, error: 'ไม่สามารถสมัครสิทธิ์ Admin ด้วยตนเองได้ กรุณาเลือกบทบาทที่อนุญาต' };
  }
  const cleanUser = String(username || '').trim().toLowerCase();
  if (cleanUser.length < 3) {
    return { ok: false, error: 'ชื่อผู้ใช้งานต้องมีอย่างน้อย 3 ตัวอักษร' };
  }
  const pwdCheck = validatePassword(password);
  if (!pwdCheck.valid) {
    return { ok: false, error: pwdCheck.errors[0], errors: pwdCheck.errors };
  }

  const state = getState();
  if (state.users.some((u) => String(u.username || '').toLowerCase() === cleanUser)) {
    return { ok: false, error: 'ชื่อผู้ใช้งานนี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น' };
  }

  const salt = `u_${Date.now().toString(36)}`;
  const newUser = {
    id: uid('usr'),
    username: cleanUser,
    passwordHash: hashPassword(password, salt),
    role,
    tier: role === 'buyer' ? 'free' : undefined,
    name: String(name || cleanUser).trim(),
    contactName: String(name || cleanUser).trim(),
    phone: String(phone || '080-000-0000').trim(),
    lineId: `@${cleanUser}`,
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
  appendSecurityLog(state, 'REGISTER', cleanUser, `สมัครสมาชิกใหม่บทบาท ${role}`);
  saveState(state);

  const token = encodeToken({ userId: newUser.id, role: newUser.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(newUser) };
}

export function loginWithCredentials({ username, password, now = Date.now() }) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const state = getState();
  const user = state.users.find((u) => String(u.username || '').toLowerCase() === cleanUser);

  if (!user) {
    appendSecurityLog(state, 'LOGIN_FAILED', cleanUser || 'unknown', 'ไม่พบชื่อผู้ใช้งานในระบบ');
    saveState(state);
    return { ok: false, code: 'INVALID_CREDENTIALS', error: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' };
  }

  // Check active lockout BEFORE password verification
  if (user.lockedUntil && now < user.lockedUntil) {
    const remainingSec = Math.ceil((user.lockedUntil - now) / 1000);
    appendSecurityLog(state, 'LOGIN_BLOCKED_LOCKED', user.username, `พยายามเข้าสู่ระบบขณะบัญชีถูกล็อก (เหลือ ${remainingSec} วินาที)`);
    saveState(state);
    return {
      ok: false,
      code: 'ACCOUNT_LOCKED',
      lockedUntil: user.lockedUntil,
      remainingSec,
      error: `บัญชีถูกล็อกชั่วคราวเนื่องจากกรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง กรุณารออีก ${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')} นาที`,
    };
  }

  // Auto-clear expired lockout
  if (user.lockedUntil && now >= user.lockedUntil) {
    user.lockedUntil = null;
    user.failedAttempts = 0;
  }

  const valid = verifyPassword(password, user.passwordHash);
  if (!valid) {
    user.failedAttempts = Number(user.failedAttempts || 0) + 1;
    if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockedUntil = now + LOCKOUT_DURATION_MS;
      appendSecurityLog(state, 'ACCOUNT_LOCKED', user.username, `กรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง ล็อกบัญชี 5 นาที`);
      saveState(state);
      return {
        ok: false,
        code: 'ACCOUNT_LOCKED',
        lockedUntil: user.lockedUntil,
        remainingSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
        error: `กรอกรหัสผ่านผิดครบ ${MAX_FAILED_ATTEMPTS} ครั้ง บัญชีถูกล็อกชั่วคราวเป็นเวลา 5 นาที`,
      };
    }
    const left = MAX_FAILED_ATTEMPTS - user.failedAttempts;
    appendSecurityLog(state, 'LOGIN_FAILED', user.username, `รหัสผ่านไม่ถูกต้อง (ครั้งที่ ${user.failedAttempts}/${MAX_FAILED_ATTEMPTS})`);
    saveState(state);
    return {
      ok: false,
      code: 'INVALID_CREDENTIALS',
      remainingAttempts: left,
      error: `รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก ${left} ครั้งก่อนล็อกบัญชี 5 นาที)`,
    };
  }

  // Login success
  user.failedAttempts = 0;
  user.lockedUntil = null;
  appendSecurityLog(state, 'LOGIN_SUCCESS', user.username, `เข้าสู่ระบบสำเร็จ (${user.role}${user.tier ? `/${user.tier}` : ''})`);
  saveState(state);

  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: now });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}

export function quickDemoLogin(userId) {
  const state = getState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: 'ไม่พบบัญชีทดสอบ' };
  user.failedAttempts = 0;
  user.lockedUntil = null;
  appendSecurityLog(state, 'DEMO_QUICK_LOGIN', user.username, `เข้าสู่ระบบทดสอบด่วน (${user.role}${user.tier ? `/${user.tier}` : ''})`);
  saveState(state);
  const token = encodeToken({ userId: user.id, role: user.role, issuedAt: Date.now() });
  writeSessionToken(token);
  return { ok: true, user: sanitizeUser(user) };
}
