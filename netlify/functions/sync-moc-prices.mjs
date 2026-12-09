import { syncWhitelegPricesFromMoc } from './_lib/mocScraper.mjs';

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return Response.json({ ok: false, error: 'Method Not Allowed' }, { status: 405 });
  }

  try {
    const result = await syncWhitelegPricesFromMoc();
    return Response.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: String(err?.message || err || 'Internal error'),
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
};
