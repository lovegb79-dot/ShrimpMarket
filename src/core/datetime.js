/**
 * ShrimpMarket — ตัวช่วยจัดรูปแบบวันที่และเวลาให้ตรงกับเวลาประเทศไทย (Asia/Bangkok, UTC+7)
 * รองรับสตริง Timestamp จาก Supabase ทั้งแบบมีและไม่มีตัว Z ต่อท้าย
 */

export function parseUtcTimestamp(raw) {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  let str = String(raw).trim();
  if (!str) return null;

  // รองรับรูปแบบ "YYYY-MM-DD HH:MM:SS" จาก Postgres โดยแปลงช่องว่างเป็น T
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
    str = str.replace(/\s+/, 'T');
  }

  // หากสตริงเวลาจากฐานข้อมูลไม่มีตัว Z หรือ offset (+07:00 / -05:00) ต่อท้าย ให้เติม Z เพื่อระบุว่าเป็น UTC
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str) && !/(?:Z|[+-]\d{2}:?\d{2}|[+-]\d{2})$/i.test(str)) {
    str = `${str}Z`;
  }

  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * แปลง Timestamp เป็นวันที่และเวลาประเทศไทย (timeZone: 'Asia/Bangkok', UTC+7)
 */
export function formatBangkokDateTime(raw) {
  const d = parseUtcTimestamp(raw);
  if (!d) return String(raw || '-');
  try {
    const formatted = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${formatted} น.`;
  } catch {
    const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    const yyyy = bkk.getUTCFullYear() + 543;
    const mm = String(bkk.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(bkk.getUTCDate()).padStart(2, '0');
    const hh = String(bkk.getUTCHours()).padStart(2, '0');
    const mi = String(bkk.getUTCMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${mi} น.`;
  }
}

/**
 * แปลง Timestamp เป็นเวลา HH:MM น. ตามเวลาประเทศไทย (Asia/Bangkok, UTC+7)
 */
export function formatBangkokTime(raw) {
  const d = parseUtcTimestamp(raw);
  if (!d) return '';
  try {
    const formatted = new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${formatted} น.`;
  } catch {
    const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    const hh = String(bkk.getUTCHours()).padStart(2, '0');
    const mi = String(bkk.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mi} น.`;
  }
}
