/**
 * ShrimpMarket — Netlify Function สำหรับ LINE Login OAuth 2.1 Callback
 * Endpoint: GET /.netlify/functions/line-login-callback?code=...&state=...
 *
 * ขั้นตอนการทำงาน:
 * 1. รับค่า `code` (และ `state` / `error`) จาก Query Parameter
 * 2. นำ `code` ไปแลก `access_token` ที่ https://api.line.me/oauth2/v2.1/token
 * 3. ใช้ `access_token` ดึงโปรไฟล์ผู้ใช้จาก https://api.line.me/v2/profile
 * 4. บันทึกหรืออัปเดตข้อมูลผู้ใช้ลงตาราง `users` ใน Supabase (อ้างอิงตาม `line_id`)
 */

const LINE_TOKEN_URL = 'https://api.line.me/oauth2/v2.1/token';
const LINE_PROFILE_URL = 'https://api.line.me/v2/profile';
const LINE_VERIFY_URL = 'https://api.line.me/oauth2/v2.1/verify';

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
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function wantsJsonResponse(req, url) {
  if (url.searchParams.get('format') === 'json') return true;
  const accept = req.headers.get('accept') || '';
  return accept.includes('application/json') && !accept.includes('text/html');
}

/**
 * 1. แลก Authorization Code เป็น Access Token จาก LINE Login API
 */
export async function exchangeLineCodeForToken({ code, redirectUri, channelId, channelSecret }) {
  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: channelId,
    client_secret: channelSecret,
  });

  const res = await fetch(LINE_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(10000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `LINE token exchange failed (HTTP ${res.status})`);
  }
  return data;
}

/**
 * 2. ดึงโปรไฟล์ผู้ใช้จาก LINE Profile API (userId, displayName, pictureUrl, statusMessage)
 */
export async function fetchLineProfile(accessToken) {
  const res = await fetch(LINE_PROFILE_URL, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(10000),
  });

  const profile = await res.json().catch(() => ({}));
  if (!res.ok || !profile.userId) {
    throw new Error(profile.message || `LINE profile fetch failed (HTTP ${res.status})`);
  }
  return profile;
}

/**
 * (ตัวเลือก) ยืนยัน id_token เพื่อดึง email หากเปิด scope openid email
 */
async function extractEmailFromIdToken(idToken, channelId) {
  if (!idToken || !channelId) return null;
  try {
    const params = new URLSearchParams({
      id_token: idToken,
      client_id: channelId,
    });
    const res = await fetch(LINE_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return typeof data.email === 'string' && data.email.trim() ? data.email.trim() : null;
  } catch {
    return null;
  }
}

/**
 * 3. บันทึกหรืออัปเดตข้อมูลผู้ใช้ LINE ลงในตาราง `users` ของ Supabase
 */
export async function upsertLineUserToSupabase({ supabaseUrl, serviceRoleKey, profile, email = null }) {
  const baseUrl = supabaseUrl.replace(/\/+$/, '');
  const table = getEnv('SUPABASE_LINE_USERS_TABLE') || 'users';
  const headers = {
    'Content-Type': 'application/json',
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };
  const nowIso = new Date().toISOString();

  // ตรวจสอบว่ามีผู้ใช้ที่ผูก line_id นี้อยู่แล้วหรือไม่
  const lookupUrl = `${baseUrl}/rest/v1/${encodeURIComponent(table)}?line_id=eq.${encodeURIComponent(profile.userId)}&select=id,display_name,email,line_id,is_active&limit=1`;
  const lookupRes = await fetch(lookupUrl, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(8000),
  });

  if (!lookupRes.ok) {
    const errText = await lookupRes.text().catch(() => '');
    throw new Error(`Supabase lookup failed (HTTP ${lookupRes.status}): ${errText}`);
  }

  const existingRows = await lookupRes.json().catch(() => []);
  const existingUser = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0] : null;

  if (existingUser) {
    const patchPayload = {
      display_name: profile.displayName || existingUser.display_name || 'LINE User',
      updated_at: nowIso,
    };
    if (email && !existingUser.email) {
      patchPayload.email = email;
    }

    const updateUrl = `${baseUrl}/rest/v1/${encodeURIComponent(table)}?id=eq.${encodeURIComponent(existingUser.id)}`;
    const updateRes = await fetch(updateUrl, {
      method: 'PATCH',
      headers: {
        ...headers,
        Prefer: 'return=representation',
      },
      body: JSON.stringify(patchPayload),
      signal: AbortSignal.timeout(8000),
    });

    if (!updateRes.ok) {
      const errText = await updateRes.text().catch(() => '');
      throw new Error(`Supabase update failed (HTTP ${updateRes.status}): ${errText}`);
    }

    const updatedRows = await updateRes.json().catch(() => []);
    return {
      isNewUser: false,
      user: updatedRows[0] || { ...existingUser, ...patchPayload },
    };
  }

  // สร้างผู้ใช้ใหม่ในตาราง users
  const insertPayload = {
    display_name: profile.displayName || 'LINE User',
    email: email || null,
    line_id: profile.userId,
    is_active: true,
    pdpa_consent_at: nowIso,
    is_sample: false,
    updated_at: nowIso,
  };

  const insertUrl = `${baseUrl}/rest/v1/${encodeURIComponent(table)}`;
  const insertRes = await fetch(insertUrl, {
    method: 'POST',
    headers: {
      ...headers,
      Prefer: 'return=representation',
    },
    body: JSON.stringify(insertPayload),
    signal: AbortSignal.timeout(8000),
  });

  if (!insertRes.ok) {
    const errText = await insertRes.text().catch(() => '');
    throw new Error(`Supabase insert failed (HTTP ${insertRes.status}): ${errText}`);
  }

  const insertedRows = await insertRes.json().catch(() => []);
  return {
    isNewUser: true,
    user: insertedRows[0] || insertPayload,
  };
}

export default async (req) => {
  if (req.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
  }

  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state') || '';
  const lineError = url.searchParams.get('error');
  const lineErrorDesc = url.searchParams.get('error_description');

  if (lineError) {
    if (wantsJsonResponse(req, url)) {
      return jsonResponse(
        {
          ok: false,
          error: lineError,
          error_description: lineErrorDesc || 'LINE Login was cancelled or denied',
        },
        400
      );
    }
    const errRedirect = new URL(getEnv('LINE_LOGIN_SUCCESS_URL') || `${url.origin}/callback`);
    errRedirect.searchParams.set('line_login', 'error');
    errRedirect.searchParams.set('error', lineError);
    if (state) errRedirect.searchParams.set('state', state);
    return new Response(null, {
      status: 302,
      headers: {
        Location: errRedirect.toString(),
        'Cache-Control': 'no-store',
      },
    });
  }

  if (!code) {
    return jsonResponse(
      {
        ok: false,
        error: 'MISSING_CODE',
        message: 'ไม่พบพารามิเตอร์ code จาก LINE Login callback',
      },
      400
    );
  }

  const channelId = getEnv('LINE_CHANNEL_ID');
  const channelSecret = getEnv('LINE_CHANNEL_SECRET');
  const redirectUri = getEnv('LINE_REDIRECT_URI') || `${url.origin}/.netlify/functions/line-login-callback`;
  const supabaseUrl = getEnv('SUPABASE_URL');
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  const missingEnv = [];
  if (!channelId) missingEnv.push('LINE_CHANNEL_ID');
  if (!channelSecret) missingEnv.push('LINE_CHANNEL_SECRET');
  if (!supabaseUrl) missingEnv.push('SUPABASE_URL');
  if (!serviceRoleKey) missingEnv.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missingEnv.length > 0) {
    return jsonResponse(
      {
        ok: false,
        error: 'MISSING_SERVER_CONFIG',
        missing: missingEnv,
      },
      500
    );
  }

  try {
    // 1. แลก code เป็น access_token
    const tokenData = await exchangeLineCodeForToken({
      code,
      redirectUri,
      channelId,
      channelSecret,
    });

    // 2. ดึงโปรไฟล์ผู้ใช้จาก LINE
    const profile = await fetchLineProfile(tokenData.access_token);

    // 3. ดึง email จาก id_token (ถ้ามี)
    const email = await extractEmailFromIdToken(tokenData.id_token, channelId);

    // 4. บันทึก/อัปเดตลงตาราง users ใน Supabase
    const { user, isNewUser } = await upsertLineUserToSupabase({
      supabaseUrl,
      serviceRoleKey,
      profile,
      email,
    });

    const responsePayload = {
      ok: true,
      isNewUser,
      state,
      user: {
        id: user.id,
        display_name: user.display_name,
        email: user.email || null,
        line_id: user.line_id,
      },
      lineProfile: {
        userId: profile.userId,
        displayName: profile.displayName,
        pictureUrl: profile.pictureUrl || null,
        statusMessage: profile.statusMessage || null,
      },
    };

    if (wantsJsonResponse(req, url)) {
      return jsonResponse(responsePayload, 200);
    }

    const successUrl = new URL(getEnv('LINE_LOGIN_SUCCESS_URL') || `${url.origin}/callback`);
    successUrl.searchParams.set('line_login', 'success');
    successUrl.searchParams.set('user_id', String(user.id || ''));
    successUrl.searchParams.set('line_id', String(profile.userId || ''));
    successUrl.searchParams.set('display_name', String(user.display_name || profile.displayName || ''));
    if (state) {
      successUrl.searchParams.set('state', state);
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: successUrl.toString(),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[LINE Login Callback Error]', err?.message || err);
    return jsonResponse(
      {
        ok: false,
        error: 'LINE_LOGIN_FAILED',
        message: String(err?.message || err || 'ไม่สามารถเข้าสู่ระบบด้วย LINE ได้'),
      },
      500
    );
  }
};
