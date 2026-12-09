/**
 * ShrimpMarket — Netlify Function สำหรับส่งแจ้งเตือน LINE OA (ทั้งสองฝั่ง) และ LINE Notify
 * Endpoint: POST /.netlify/functions/line-notify-dispatch
 *
 * รองรับ:
 * 1. LINE OA Messaging API (https://api.line.me/v2/bot/message/push) แจ้งผู้ซื้อและเกษตรกร
 * 2. LINE Notify API (https://notify-api.line.me/api/notify) ติดตามอุณหภูมิตู้แช่และตำแหน่งรถขนส่ง
 */

const LINE_OA_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
const LINE_NOTIFY_URL = 'https://notify-api.line.me/api/notify';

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

async function sendLineOaPush(accessToken, toUserId, messageText) {
  if (!accessToken || !toUserId || !/^U[0-9a-fA-F]{10,}$/.test(toUserId)) {
    return { sent: false, simulated: true };
  }
  const res = await fetch(LINE_OA_PUSH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      to: toUserId,
      messages: [{ type: 'text', text: messageText }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  return { sent: res.ok, status: res.status, simulated: false };
}

async function sendLineNotify(notifyToken, messageText) {
  if (!notifyToken) {
    return { sent: false, simulated: true };
  }
  const params = new URLSearchParams({ message: messageText });
  const res = await fetch(LINE_NOTIFY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Bearer ${notifyToken}`,
    },
    body: params.toString(),
    signal: AbortSignal.timeout(8000),
  });
  return { sent: res.ok, status: res.status, simulated: false };
}

export default async (req) => {
  if (req.method !== 'POST') {
    return Response.json({ ok: false, error: 'Method Not Allowed' }, { status: 405 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: 'INVALID_JSON' }, { status: 400 });
  }

  const eventType = String(body?.eventType || 'order_confirmed');
  const message = String(body?.message || '').trim();
  const farmerLineUserId = String(body?.farmerLineUserId || '').trim();
  const buyerLineUserId = String(body?.buyerLineUserId || '').trim();

  if (!message) {
    return Response.json({ ok: false, error: 'MISSING_MESSAGE' }, { status: 400 });
  }

  const oaToken = getEnv('LINE_OA_CHANNEL_ACCESS_TOKEN');
  const notifyToken = getEnv('LINE_NOTIFY_TOKEN');

  try {
    const [farmerRes, buyerRes, notifyRes] = await Promise.all([
      sendLineOaPush(oaToken, farmerLineUserId, message).catch(() => ({ sent: false, simulated: true })),
      sendLineOaPush(oaToken, buyerLineUserId, message).catch(() => ({ sent: false, simulated: true })),
      sendLineNotify(notifyToken, message).catch(() => ({ sent: false, simulated: true })),
    ]);

    return Response.json(
      {
        ok: true,
        eventType,
        channels: {
          lineOaFarmer: farmerRes,
          lineOaBuyer: buyerRes,
          lineNotify: notifyRes,
        },
        sentAt: new Date().toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return Response.json(
      { ok: false, error: String(err?.message || err) },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
};
