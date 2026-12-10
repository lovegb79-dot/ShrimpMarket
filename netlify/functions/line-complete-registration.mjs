/**
 * ShrimpMarket — Netlify Function สำหรับบันทึกข้อมูลลงทะเบียนเพิ่มเติมของผู้ใช้ LINE
 * Endpoint: POST /.netlify/functions/line-complete-registration
 *
 * บันทึก/อัปเดตข้อมูลผู้ใช้ใหม่จาก LINE ลงตาราง `public.users`, `public.user_roles`,
 * และบันทึก Log ลง `public.admin_logs` ใน Supabase
 */

const ALLOWED_ROLES = ['farmer', 'buyer', 'crew_leader', 'transport_provider'];

const LOCATION_CODE_TO_UUID = {
  chachoengsao: '10000000-0000-4000-8000-000000000001',
  chonburi: '10000000-0000-4000-8000-000000000002',
  samut_sakhon: '10000000-0000-4000-8000-000000000003',
  bangkok: '10000000-0000-4000-8000-000000000004',
  rayong: '10000000-0000-4000-8000-000000000005',
  nakhon_pathom: '10000000-0000-4000-8000-000000000006',
  chiang_mai: '10000000-0000-4000-8000-000000000007',
  khon_kaen: '10000000-0000-4000-8000-000000000008',
  phuket: '10000000-0000-4000-8000-000000000009',
};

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

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export default async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const lineUserId = String(body?.line_user_id || body?.line_id || '').trim();
  const displayName = String(body?.display_name || body?.name || '').trim();
  const role = String(body?.role || '').trim();
  const phone = String(body?.phone || '').trim();
  const emailRaw = String(body?.email || '').trim().toLowerCase();
  const email = emailRaw || null; // อีเมลเป็นไม่บังคับกรอก (Optional)
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const provinceCode = String(body?.province_id || 'chachoengsao').trim();
  const provinceUuid = UUID_REGEX.test(provinceCode)
    ? provinceCode
    : LOCATION_CODE_TO_UUID[provinceCode] || LOCATION_CODE_TO_UUID.chachoengsao;

  if (!lineUserId) {
    return jsonResponse({ ok: false, error: 'MISSING_LINE_USER_ID', message: 'ไม่พบรหัส LINE User ID' }, 400);
  }
  if (!ALLOWED_ROLES.includes(role)) {
    return jsonResponse({ ok: false, error: 'INVALID_ROLE', message: 'กรุณาเลือกบทบาทการใช้งานให้ถูกต้อง' }, 400);
  }
  if (!displayName) {
    return jsonResponse({ ok: false, error: 'MISSING_NAME', message: 'กรุณากรอกชื่อ-นามสกุล หรือชื่อฟาร์ม/กิจการ' }, 400);
  }
  if (!phone) {
    return jsonResponse({ ok: false, error: 'MISSING_PHONE', message: 'กรุณากรอกเบอร์โทรศัพท์ติดต่อ' }, 400);
  }

  const supabaseUrl = getEnv('SUPABASE_URL');
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: 'MISSING_SERVER_CONFIG' }, 500);
  }

  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const headers = {
    'Content-Type': 'application/json',
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };
  const nowIso = new Date().toISOString();

  try {
    // 1. ตรวจสอบว่ามี record เดิมตาม line_id หรือไม่
    const lookupRes = await fetch(
      `${baseUrl}/rest/v1/users?line_id=eq.${encodeURIComponent(lineUserId)}&select=id,display_name,email,phone,line_id&limit=1`,
      { method: 'GET', headers, signal: AbortSignal.timeout(8000) }
    );
    const existingRows = lookupRes.ok ? await lookupRes.json().catch(() => []) : [];
    const existing = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0] : null;

    let savedUser;
    if (existing) {
      const patchRes = await fetch(
        `${baseUrl}/rest/v1/users?id=eq.${encodeURIComponent(existing.id)}`,
        {
          method: 'PATCH',
          headers: { ...headers, Prefer: 'return=representation' },
          body: JSON.stringify({
            display_name: displayName,
            phone,
            email,
            province_id: provinceUuid,
            is_active: true,
            pdpa_consent_at: nowIso,
            updated_at: nowIso,
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!patchRes.ok) {
        const errText = await patchRes.text().catch(() => '');
        throw new Error(`Supabase user update failed: ${errText}`);
      }
      const rows = await patchRes.json().catch(() => []);
      savedUser = rows[0] || { ...existing, display_name: displayName, phone, email };
    } else {
      const insertRes = await fetch(`${baseUrl}/rest/v1/users`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({
          display_name: displayName,
          phone,
          email,
          line_id: lineUserId,
          province_id: provinceUuid,
          is_active: true,
          pdpa_consent_at: nowIso,
          is_sample: false,
          updated_at: nowIso,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!insertRes.ok) {
        const errText = await insertRes.text().catch(() => '');
        throw new Error(`Supabase user insert failed: ${errText}`);
      }
      const rows = await insertRes.json().catch(() => []);
      savedUser = rows[0];
    }

    // 2. บันทึกบทบาท (role) และ user_id ลงตาราง public.user_roles ทันทีหลังสร้าง/อัปเดตผู้ใช้
    if (!savedUser?.id) {
      throw new Error('Supabase did not return saved user id');
    }

    const existingRoleRes = await fetch(
      `${baseUrl}/rest/v1/user_roles?user_id=eq.${encodeURIComponent(savedUser.id)}&select=id,role&limit=1`,
      { method: 'GET', headers, signal: AbortSignal.timeout(8000) }
    );
    const existingRoles = existingRoleRes.ok ? await existingRoleRes.json().catch(() => []) : [];
    let savedRoleRecord = null;

    if (Array.isArray(existingRoles) && existingRoles.length > 0) {
      // ล็อกบทบาทเดิมหากมีอยู่แล้ว หรืออัปเดตหากยังว่าง
      savedRoleRecord = existingRoles[0];
    } else {
      const insertRoleRes = await fetch(`${baseUrl}/rest/v1/user_roles`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify([{ user_id: savedUser.id, role }]),
        signal: AbortSignal.timeout(8000),
      });
      if (!insertRoleRes.ok) {
        const errText = await insertRoleRes.text().catch(() => '');
        throw new Error(`Supabase user_roles insert failed (HTTP ${insertRoleRes.status}): ${errText}`);
      }
      const insertedRoleRows = await insertRoleRes.json().catch(() => []);
      savedRoleRecord = insertedRoleRows[0] || { user_id: savedUser.id, role };
    }

    // 3. บันทึก Log การสมัคร/เข้าสู่ระบบลง admin_logs
    await fetch(`${baseUrl}/rest/v1/admin_logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify([{
        actor_id: savedUser.id,
        action: 'LINE_ONBOARDING_REGISTER',
        entity: 'user_roles',
        after_data: {
          user_id: savedUser.id,
          line_user_id: lineUserId,
          display_name: displayName,
          role: savedRoleRecord?.role || role,
          phone,
          email,
          province_code: provinceCode,
          district: body?.district || null,
          company_name: body?.company_name || null,
          jorsorkor13: body?.jorsorkor13 || null,
          sample_apd_no: body?.sample_apd_no || null,
        },
      }]),
      signal: AbortSignal.timeout(6000),
    }).catch(() => {});

    return jsonResponse({
      ok: true,
      roleSaved: Boolean(savedRoleRecord),
      user: {
        id: savedUser.id,
        display_name: displayName,
        phone,
        email,
        line_id: lineUserId,
        role: savedRoleRecord?.role || role,
      },
    });
  } catch (err) {
    console.error('[LINE Complete Registration Error]', err?.message || err);
    return jsonResponse(
      { ok: false, error: 'REGISTRATION_SAVE_FAILED', message: String(err?.message || err) },
      500
    );
  }
};
