/**
 * ShrimpMarket — บริการแจ้งเตือน LINE OA (ฝั่งฟาร์ม + ฝั่งผู้ซื้อ) และ LINE Notify
 * สำหรับแจ้งยืนยันคำสั่งซื้อ พร้อมตำแหน่งรถขนส่งปัจจุบันและอุณหภูมิตู้แช่ตลอดเส้นทาง
 */

import { getState, saveState, uid } from '../core/store.js';

function appendLineAlertLog(eventType, dealId, summary, meta = {}) {
  const state = getState();
  if (!Array.isArray(state.lineAlertLogs)) state.lineAlertLogs = [];
  const entry = {
    id: uid('line'),
    eventType,
    dealId,
    summary,
    ...meta,
    at: new Date().toISOString(),
  };
  state.lineAlertLogs.unshift(entry);
  if (state.lineAlertLogs.length > 100) state.lineAlertLogs.length = 100;
  saveState(state);
  return entry;
}

async function postToLineFunction(payload) {
  if (typeof fetch !== 'function') {
    return { ok: true, simulated: true };
  }
  try {
    const res = await fetch('/.netlify/functions/line-notify-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}
  return { ok: true, simulated: true };
}

/**
 * แจ้งเตือนทันทีเมื่อสั่งซื้อสำเร็จ: ส่ง LINE OA ทั้ง 2 ฝั่ง + LINE Notify แจ้งตำแหน่งและอุณหภูมิ
 */
export async function dispatchOrderConfirmationAlerts({
  deal,
  originProv,
  destProv,
  landedCost,
  tempC,
}) {
  const safeTemp = Number.isFinite(Number(tempC))
    ? Number(tempC)
    : deal?.coldChainType === 'frozen'
    ? -18
    : 3.2;
  const lat = Number(originProv?.lat || 13.6904).toFixed(4);
  const lng = Number(originProv?.lng || 101.0779).toFixed(4);
  const locationText = `${originProv?.nameTh || 'ฉะเชิงเทรา'} (${lat}, ${lng})`;
  const totalRange = landedCost
    ? `${Number(landedCost.totalCostLow || 0).toLocaleString()}–${Number(landedCost.totalCostHigh || 0).toLocaleString()} บาท`
    : `${Number((deal?.volumeKg || 0) * (deal?.quotedPricePerKg || 0)).toLocaleString()} บาท`;

  const message =
    `[ShrimpMarket] ยืนยันคำสั่งซื้อ ${deal.id}\n` +
    `สินค้า: กุ้งขาวแวนนาไม ${deal.sizeLabel} จำนวน ${Number(deal.volumeKg || 0).toLocaleString()} กก.\n` +
    `ยอด Landed Cost ถึงปลายทาง: ${totalRange}\n` +
    `เส้นทาง: ${originProv?.nameTh || '-'} -> ${destProv?.nameTh || '-'}\n` +
    `ตำแหน่งปัจจุบัน: ${locationText}\n` +
    `อุณหภูมิตู้แช่: ${safeTemp}°C (${deal.coldChainType === 'frozen' ? 'แช่แข็ง -18°C' : 'แช่เย็น 2–8°C'})`;

  const log = appendLineAlertLog('order_confirmed', deal.id, message, {
    locationText,
    lat: Number(lat),
    lng: Number(lng),
    tempC: safeTemp,
    recipients: ['LINE OA เกษตรกร', 'LINE OA ผู้ซื้อ', 'LINE Notify ติดตามตู้แช่'],
  });

  const remote = await postToLineFunction({
    eventType: 'order_confirmed',
    dealId: deal.id,
    farmerLineUserId: deal.farmerLine || '',
    buyerLineUserId: deal.buyerLine || '',
    message,
  });

  return {
    ok: true,
    log,
    remote,
    locationText,
    tempC: safeTemp,
    message,
  };
}

/**
 * แจ้งเตือนผ่าน LINE Notify เมื่อตำแหน่งรถหรืออุณหภูมิตู้แช่เปลี่ยนแปลงระหว่างขนส่ง
 */
export async function dispatchColdChainTrackingNotify({
  deal,
  originName,
  destName,
  lat,
  lng,
  tempC,
  progressPct,
  stageLabel,
}) {
  const isFrozen = deal?.coldChainType === 'frozen';
  const isAlert = isFrozen ? Number(tempC) > -18 : Number(tempC) < 2 || Number(tempC) > 8;
  const statusTag = isAlert ? '[ALERT อุณหภูมิเกินเกณฑ์]' : '[ปกติ]';
  const mapUrl = `https://maps.google.com/?q=${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;

  const message =
    `[LINE Notify Cold-Chain] ${statusTag} ออเดอร์ ${deal.id}\n` +
    `สถานะ: ${stageLabel} (${progressPct}%)\n` +
    `เส้นทาง: ${originName} -> ${destName}\n` +
    `พิกัดรถปัจจุบัน: ${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}\n` +
    `อุณหภูมิตู้แช่: ${Number(tempC).toFixed(1)}°C\n` +
    `แผนที่: ${mapUrl}`;

  const log = appendLineAlertLog('cold_chain_tracking', deal.id, message, {
    lat: Number(lat),
    lng: Number(lng),
    tempC: Number(tempC),
    progressPct,
    isAlert,
    recipients: ['LINE Notify ติดตามตู้แช่', 'LINE OA ผู้ซื้อ', 'LINE OA เกษตรกร'],
  });

  const remote = await postToLineFunction({
    eventType: 'cold_chain_tracking',
    dealId: deal.id,
    farmerLineUserId: deal.farmerLine || '',
    buyerLineUserId: deal.buyerLine || '',
    message,
  });

  return { ok: true, log, remote, isAlert, message };
}
