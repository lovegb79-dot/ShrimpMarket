import { syncWhitelegPricesFromMoc } from './_lib/mocScraper.mjs';

export default async (req) => {
  let nextRun = null;
  try {
    const body = await req.json();
    nextRun = body?.next_run || null;
  } catch {}

  const result = await syncWhitelegPricesFromMoc();
  console.log('[MOC Daily Cron]', {
    nextRun,
    source: result.source,
    fallbackUsed: result.fallbackUsed,
    priceDate: result.priceDate,
    count: result.rows?.length || 0,
  });
};

// รันอัตโนมัติทุกวัน เวลา 09:00 น. ตามเวลาประเทศไทย (02:00 UTC)
export const config = {
  schedule: '0 2 * * *',
};
